# COMPLETE PROJECT GUIDE — Sen Mermer Platform

Bu doküman, Sen Mermer Platform'un tüm mimarisini, başka bir geliştiricinin veya yapay zekanın sistemi anlayıp genişletebileceği ayrıntıda açıklar. Gerçek secret veya SQL parolası bu dokümanda yer almaz.

---

## 1. Projenin Amacı

Sen Mermer Platform, şirket bünyesindeki tüm uygulamaların tek merkezi panelden listelendiği, açıldığı ve yetkilendirildiği bir kimlik/erişim yönetim platformudur. Sorumlulukları:

- Merkezi kullanıcı girişi (username + parola, JWT access token + opaque refresh token)
- Kullanıcı, departman, rol, permission yönetimi
- Uygulama katalogu ve dashboard erişim yönetimi
- Uygulama içi `view/edit/delete/admin` scope yetkileri
- Session yönetimi, refresh token rotation, hesap kilitleme
- Login geçmişi, audit log, bildirim sistemi

Temel ilke: **SenMermerPlatformDB tek doğruluk kaynağıdır. Backend güvenlik sınırıdır. Frontend yalnız UX için yetkisiz alanları gizler.**

---

## 2. Repo Yapısı

```
sen-mermer-platform/
  package.json              # npm workspaces (backend, frontend)
  tsconfig.base.json        # ortak strict TS ayarları
  docs/database/SenMermerPlatformDB.schema.sql   # idempotent şema
  backend/
    src/
      app.ts                # express kurulumu (helmet→cors→json→ctx→log→ratelimit→router→404→error)
      server.ts             # başlangıç: DB testi + listen + graceful shutdown
      routes.ts             # /api router birleşimi
      config/env.ts         # zod env validation (.env loader dahil)
      config/database.ts    # mssql singleton pool
      modules/
        auth/               # login, refresh, logout, me, change-password + authenticate middleware
        users/ departments/ roles/ permissions/ applications/
        sessions/ notifications/ audit/ dashboard/
        rbac/               # permission katalogu, alias tanımları, requirePermission middleware
      shared/
        errors/ middleware/ responses/ logger/ security/ types/ utils/
      scripts/
        bootstrapDatabase.ts  # DB + şema + permission + sistem rolleri
        bootstrapAdmin.ts     # ilk admin kullanıcı
  frontend/
    src/
      app/                  # App + router
      features/             # sayfalar (auth, dashboard, users, departments, roles,
                            #  applications, notifications, sessions, audit)
      shared/
        api/client.ts       # fetch wrapper, memory access token, single-flight refresh
        auth/               # AuthProvider, RequireAuth, RequirePermission, alias katalogu
        layout/ ui/
```

Her backend modülü `routes → controller → service → repository` katmanlarına ayrılır. Controller ince tutulur; iş kuralları service'te, SQL repository'dedir. Tüm istek gövdeleri zod ile doğrulanır; hatalar `AppError` üzerinden merkezi error handler'a akar.

---

## 3. Auth Akışı

### Login (`POST /api/auth/login`)
1. Kullanıcı username ile bulunur (yoksa genel `AUTH_INVALID_CREDENTIALS` — user enumeration önlenir).
2. `inactive` → `AUTH_USER_NOT_ACTIVE`; `locked_until_at` gelecekte → `AUTH_ACCOUNT_LOCKED`.
3. `bcrypt.compare` ile parola doğrulanır. Başarısızsa: login_history yazılır, sayaç artar, `ACCOUNT_LOCK_MAX_ATTEMPTS` aşılırsa `locked_until_at = now + ACCOUNT_LOCK_MINUTES`.
4. Başarılıysa: sayaç sıfırlanır, `last_login_at` güncellenir, yeni `user_sessions` kaydı açılır.
5. Güncel roller + permissionlar DB'den okunur, alias expansion uygulanır.
6. Access token (JWT, claims: `sub`, `sid`, `username`, `email`, `roles`, `permissions`) ve opaque refresh token üretilir. Refresh token DB'ye **SHA-256 hash** olarak yeni bir `family_id` ile yazılır.
7. login_history + audit log yazılır; kullanıcı ve token bilgileri dönülür.

### Authenticate Middleware (her protected istek)
Bearer token doğrulanır → kullanıcı DB'den yüklenir (aktif mi?) → session DB'den yüklenir (revoke edilmemiş ve süresi geçmemiş mi?) → güncel rol + permission DB'den okunur → alias expansion → `req.currentUser` oluşturulur → `last_seen_at` kontrollü güncellenir (≥30 sn aralıkla).

**Token içindeki `roles`/`permissions` claimlerine güvenilmez; nihai karar her istekte DB verisiyle verilir.** Bu sayede permission kaldırıldığında veya kullanıcı pasifleştirildiğinde eski access token işe yaramaz.

### Refresh (`POST /api/auth/refresh`) — rotation zorunlu
Transaction içinde: token hash ile bulunur → yoksa reddet → **revoke edilmişse reuse kabul edilir, tüm `family_id` ailesi ve session revoke edilir** (`AUTH_REFRESH_TOKEN_REUSED`) → süresi/sessionı/kullanıcısı kontrol edilir → eski token revoke edilip `replaced_by_token_id` set edilir, aynı family ile yeni token yazılır → yeni access+refresh çifti dönülür.

### Logout
Session + bağlı refresh tokenlar revoke edilir; idempotenttir.

### Parola değiştirme (`PUT /api/auth/change-password`)
Mevcut parola doğrulanır, yeni parola (≥8) bcrypt ile hashlenir, `password_changed_at` güncellenir, istenirse diğer sessionlar revoke edilir.

---

## 4. Session ve Refresh Token Modeli

- `user_sessions`: her login bir session. `expires_at` = refresh TTL. `revoked_at` + `revoke_reason` ile sonlandırılır. Revoke edilen session, access token süresi dolmamış olsa bile authenticate middleware'de reddedilir.
- `refresh_tokens`: session'a bağlı, hash saklanır, `family_id` rotation zincirini takip eder. Reuse → aile revoke.
- Kullanıcı pasifleştirildiğinde (`users.status.update`) tüm sessionları + refresh tokenları revoke edilir.
- Admin parola sıfırladığında varsayılan olarak hedef kullanıcının sessionları revoke edilir.

---

## 5. Permission Katalogu ve Aliaslar

Katalog `backend/src/modules/rbac/permission.catalog.ts` içindedir ve bootstrap'ta `permissions` tablosuna idempotent yazılır:

`dashboard.read`; `users.read/create/update/status.update/roles.assign/password.update`; `departments.read/create/update/delete`; `roles.read/create/update/delete/permissions.assign`; `applications.read/create/update/delete/roles.assign/users.assign/permissions.assign`; `notifications.read/create/manage`; `audit.read`; `sessions.read/revoke`.

Aliaslar (`users.manage`, `departments.manage`, `roles.manage`, `applications.manage`, `notifications.manage`, `sessions.manage`) backend `permission.aliases.ts` ve frontend `shared/auth/permissions.ts` dosyalarında **birebir aynı** tanımlanır; `expandPermissions()` iki tarafta aynı sonucu verir. Alias DB'de gerçek permission olarak tutulmaz; role atanırken gerçek kodlara genişletilir.

Sistem rolleri (bootstrap): `PlatformYoneticisi` (tüm katalog; silinemez, pasifleştirilemez, permissionları API'den değiştirilemez) ve `ITEkibi` (tüm manage aliasları + `audit.read` + `dashboard.read`).

RBAC middleware: `requirePermission(code)`, `requireAnyPermission(codes)`, `requireAllPermissions(codes)`.

---

## 6. Veritabanı Tabloları (dbo)

| Tablo | Amaç |
| --- | --- |
| `departments` | Parent-child destekli departmanlar; `code` unique; kendi parent'ı olamaz (CHECK) |
| `users` | Kullanıcılar; `username` unique (CI), email filtered-unique; status: active/inactive/locked; kilit alanları; `last_application_id` |
| `applications` | Uygulama katalogu; `app_key` unique teknik anahtar; soft delete = `is_active=0` |
| `roles` | Roller; `code` unique (regex `^[A-Za-z][A-Za-z0-9_]*$`); `is_system` korumalı |
| `permissions` | Permission katalogu; `code` unique, `resource` + `action` |
| `role_permissions` | Rol ↔ permission (PK: role_id+permission_id) |
| `user_roles` | Kullanıcı ↔ rol (PK: user_id+role_id, `assigned_by`) |
| `application_role_access` | Dashboard erişimi: rol bazlı |
| `application_user_access` | Dashboard erişimi: direkt kullanıcı |
| `application_permission_grants` | Uygulama içi scope grantleri; CHECK: role_id XOR user_id; filtered unique indexlerle duplicate engellenir |
| `user_application_overrides` | Kullanıcı bazlı allow/deny; PK: user_id+application_id |
| `user_sessions` | Sessionlar (revoke, expiry, last_seen) |
| `refresh_tokens` | Hash + family_id + replaced_by zinciri |
| `password_reset_tokens` | Reset token hashleri (altyapı hazır) |
| `audit_logs` | Append-only audit; `details_json` ISJSON CHECK |
| `notifications` | Bildirimler (direkt kullanıcı veya rol hedefli) |
| `notification_role_targets` | Bildirim ↔ rol hedefleri |
| `notification_user_reads` | Rol bildirimlerinin kullanıcı bazlı okunma durumu |
| `login_history` | Her login denemesi (başarılı/başarısız + neden) |

Tüm PK'ler `uniqueidentifier NEWID()`, tarihler `datetime2` (UTC, `SYSUTCDATETIME()`). Şema scripti tamamen idempotenttir (IF NOT EXISTS).

---

## 7. Dashboard Erişim Hesaplaması

`GET /api/applications` normal kullanıcı için (SQL'de tek sorguda):

```
uygulama aktif
AND NOT EXISTS (deny override)
AND ( EXISTS (allow override)
   OR EXISTS (direkt kullanıcı erişimi)
   OR EXISTS (aktif rolü üzerinden rol erişimi) )
```

Öncelik: **deny override → allow override → direkt erişim → rol erişimi → varsayılan deny.**

Normal kullanıcıya yalnız `id, appKey, name, description, iconUrl, launchUrl, scopes` döner; erişim atamaları/grant detayları gönderilmez. `applications.read` permissionı olan yönetici tüm uygulamaları erişim ve grant detaylarıyla görür (`mode: "admin"`).

`POST /api/applications/:id/launch`: erişim tekrar doğrulanır, `users.last_application_id` güncellenir, audit yazılır, `launchUrl` dönülür.

---

## 8. Uygulama Scope Sistemi

`application_permission_grants` dashboard erişiminden tamamen ayrıdır. Her grant: `application_id + permission_scope (view|edit|delete|admin) + (role_id XOR user_id)`. Kullanıcının bir uygulamadaki scope'ları; kendisine direkt verilen grantler + aktif rollerine verilen grantlerin birleşimidir ve yalnız ilgili `application_id` için geçerlidir. Dashboard response'unda `scopes` alanı olarak döner — hedef uygulamalar bu bilgiyi platformdan alarak kendi iç yetkilendirmesinde kullanabilir.

---

## 9. Yeni Uygulamaların Platforma Entegrasyonu

1. Yönetici panelden uygulama oluşturur (`app_key` sabit teknik anahtar, `launch_url` https).
2. Dashboard erişimi (roller/kullanıcılar) ve scope grantleri atanır.
3. Kullanıcı dashboard'dan "Uygulamayı Aç" dediğinde platform `launch` endpointi ile erişimi doğrular ve hedef URL'e yönlendirir.
4. Hedef uygulama, kullanıcının platform access tokenını `GET /api/auth/me` veya kendi backend'inden platform API'sine sorarak doğrulayabilir; `applications` response'undaki `scopes` ile `view/edit/delete/admin` kararını verir.
5. İleride uygulamaya özel rol/permission için `roles.application_id` ve `permissions.application_id` kolonları hazırdır.

---

## 10. Standart API Response

Başarılı: `{ success: true, data, meta: { requestId, timestamp, pagination? } }`
Hatalı: `{ success: false, error: { code, message, details }, meta }`

Hata kodları `backend/src/shared/errors/errorCodes.ts` içinde tanımlıdır (VALIDATION_ERROR, AUTH_*, PERMISSION_*, USER_*, ROLE_*, DEPARTMENT_*, APPLICATION_*, NOTIFICATION_NOT_FOUND, SESSION_NOT_FOUND, AUDIT_LOG_NOT_FOUND, ...). Production'da stack trace ve iç hata detayı response'a sızmaz.

Tüm liste endpointlerinde server-side pagination vardır (`?page=&pageSize=`, max pageSize 100); arama/filtreler parameterized'dır; sorting whitelist ile yapılır.

---

## 11. Tüm Endpointler

README'deki endpoint listesi geçerlidir. Permission eşlemesi:

| Endpoint | Permission |
| --- | --- |
| `GET /users`, `GET /users/:id` | `users.read` |
| `POST /users` | `users.create` |
| `PUT /users/:id` | `users.update` |
| `PUT /users/:id/password` | `users.password.update` |
| `PUT /users/:id/status` | `users.status.update` (pasifleştirme sessionları revoke eder) |
| `PUT /users/:id/roles` | `users.roles.assign` (PlatformYoneticisi rolünü yalnız platform yöneticisi atayabilir) |
| `departments` CRUD | `departments.read/create/update/delete` (silme = pasifleştirme; alt departman/kullanıcı varsa engellenir) |
| `roles` CRUD + permissions | `roles.*` (sistem rolleri silinemez; PlatformYoneticisi permissionları değiştirilemez) |
| `GET /permissions` | `roles.read` veya ilgili assign permissionları |
| `applications` CRUD + access/permissions/overrides | `applications.*` |
| `GET /applications` (liste) | authenticate yeterli — içerik permissiona göre değişir |
| `POST /applications/:id/launch` | authenticate + erişim hesaplaması |
| `notifications` GET/read-toggle/read-all | authenticate (kendi bildirimleri) |
| `POST /notifications` | `notifications.create`; `DELETE` → `notifications.manage` |
| `GET /sessions` | `sessions.read`; `DELETE /sessions/:id` → kendi sessionı serbest, başkası için `sessions.revoke` |
| `GET /audit-logs*` | `audit.read` |
| `GET /dashboard/metrics` | `users.read` |

---

## 12. Frontend Mimarisi

- **AuthProvider**: `user, isAuthenticated, isLoading, isAdmin, permissions, login, logout, refreshSession, refreshCurrentUser, hasPermission, hasAnyPermission, hasAllPermissions`.
- Access token **yalnız memory'de** tutulur. Refresh token sayfa yenilemede oturum sürekliliği için localStorage'da saklanır (`smp.refreshToken`); rotation + reuse-revoke + kısa access TTL ile risk azaltılır. Daha yüksek güvenlik istenirse httpOnly cookie mimarisine geçilebilir (bilinen genişletme noktası).
- API client: Authorization header, 401'de **single-flight** refresh (eşzamanlı istekler tek refresh çağrısını bekler), refresh başarısızsa session temizlenip login'e düşülür.
- **Yetki tazeleme**: `/api/auth/me` 10 sn'de bir (`ME_POLL_INTERVAL_MS`), ayrıca window focus ve tab visible olaylarında çağrılır. Permission değişirse context güncellenir; menüler/butonlar anında kaybolur. 403'te "erişim reddedildi" mesajı gösterilir.
- **UI kuralları**: `PermissionGuard` yetkisiz butonu hiç render etmez (disabled değil); submit handler'larda da permission kontrolü vardır; route'lar `RequirePermission` ile korunur. Backend kontrolü her durumda asıl sınırdır.
- Tüm sayfalarda loading / empty / error durumları gösterilir.

---

## 13. Bootstrap İşlemleri

- `npm run db:bootstrap` → master'a bağlanır, DB yoksa oluşturur, şema scriptini GO batch'leri halinde uygular, permission katalogunu ve sistem rollerini idempotent ekler. Tekrar çalıştırmak duplicate üretmez; hata durumunda açık mesajla exit 1.
- `npm run admin:create` → `ADMIN_USERNAME/ADMIN_DISPLAY_NAME/ADMIN_EMAIL/ADMIN_INITIAL_PASSWORD` env veya `--username/--password/...` CLI argümanları. Parola yoksa güvenli parola üretilip bir kez ekrana yazılır. Kullanıcı varsa duplicate oluşturmaz, yalnız aktiflik/kilit durumunu düzeltir ve rol atamasını garantiler. Parola hiçbir yere loglanmaz. Admin username'i UI'dan değiştirilemez, hesap pasifleştirilemez, PlatformYoneticisi rolü düşürülemez.

---

## 14. Transaction Kullanılan İşlemler

Kullanıcı oluşturma+rol atama; rol değiştirme (replace); rol oluşturma+permission atama; rol permission güncelleme; uygulama oluşturma+erişim+grant; access/grant/override replace işlemleri; refresh token rotation; bildirim oluşturma+rol hedefleri; admin bootstrap. Hata durumunda rollback yapılır.

---

## 15. Bilinen Genişletme Noktaları

- `password_reset_tokens` tablosu hazır; self-service parola sıfırlama endpointi eklenebilir.
- `roles.application_id` / `permissions.application_id` ile uygulamaya özel rol/permission.
- Refresh token httpOnly cookie mimarisi.
- Bildirimlerde gerçek zamanlılık (SSE/WebSocket) — şu an 30 sn polling.
- `notification_user_reads` üzerinden bildirim okunma raporları.
- Departman hiyerarşisinde derinlik/döngü kontrolü (şu an yalnız self-parent engellenir).

---

## 16. Test Kontrol Listesi

Otomatik test altyapısı bu fazda kurulmadı; aşağıdaki senaryolar manuel/ileride otomatik doğrulanmalıdır:

**Auth**: doğru giriş ✓ / yanlış parola reddi ✓ / inactive ve kilitli kullanıcı reddi ✓ / sayaç artışı ve sıfırlanması ✓ / session oluşumu ✓ / rotation ✓ / reuse'da aile revoke ✓ / logout revoke ✓ / revoke edilmiş sessionla erişim reddi ✓
**RBAC**: permissionsuz 403 ✓ / permission kaldırılınca eski tokenla red ✓ / pasif kullanıcı eski tokenla red ✓ / sistem rolü silinemez ✓
**Uygulama erişimi**: rol erişimi ✓ / direkt erişim ✓ / erişimsiz görünmez ✓ / deny override engeller ✓ / allow override verir ✓ / scope grantleri doğru application_id ile hesaplanır ✓
**Frontend**: yetkisiz buton görünmez ✓ / polling ile yetki düşmesi yansır ✓ / 401'de logout ✓ / 403 mesajı ✓ / dashboard yalnız erişilen uygulamaları gösterir ✓
**DB**: bootstrap idempotent ✓ / unique constraintler ✓ / FK'ler ✓ / transaction rollback ✓
