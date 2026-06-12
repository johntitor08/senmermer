# Sen Mermer Platform

Şirket içi merkezi uygulama platformu. Tüm şirket uygulamaları tek bir dashboard üzerinden listelenir, açılır ve yetkilendirilir.

## Teknoloji Stack

| Katman | Teknoloji |
| --- | --- |
| Backend | Node.js, Express, TypeScript, mssql, zod, jsonwebtoken, bcryptjs, pino, helmet, cors, express-rate-limit |
| Frontend | React 18, TypeScript, Vite, Mantine UI 7, React Router 6, Tabler Icons |
| Veritabanı | Microsoft SQL Server — `SenMermerPlatformDB` |

## Kurulum

```bash
# 1. Bağımlılıkları yükle (monorepo, npm workspaces)
npm install

# 2. Backend ortam değişkenlerini ayarla
#    backend/.env.example dosyasını backend/.env olarak kopyalayıp doldur

# 3. Veritabanını oluştur (DB + şema + permission katalogu + sistem rolleri, idempotent)
npm run db:bootstrap

# 4. İlk admin kullanıcıyı oluştur
#    Parola ADMIN_INITIAL_PASSWORD env değişkeni veya --password= argümanı ile verilebilir.
#    Verilmezse güvenli bir parola üretilir ve bir kez ekrana yazılır.
npm run admin:create
# veya
npm run admin:create --workspace backend -- --username=admin --password=GucluParola1

# 5. Backend'i başlat (http://localhost:4000)
npm run dev:backend

# 6. Frontend'i başlat (http://localhost:5173)
npm run dev:frontend
```

## Diğer Komutlar

```bash
npm run typecheck   # tüm workspace'lerde TypeScript kontrolü
npm run build       # production build (backend dist/ + frontend dist/)
```

## Ortam Değişkenleri (backend/.env)

| Değişken | Açıklama |
| --- | --- |
| SQL_SERVER, SQL_PORT, SQL_DATABASE, SQL_USER, SQL_PASSWORD | SQL Server bağlantısı |
| SQL_ENCRYPT, SQL_TRUST_SERVER_CERTIFICATE, SQL_CONNECTION_TIMEOUT_MS | Bağlantı seçenekleri |
| JWT_ACCESS_SECRET, JWT_REFRESH_SECRET | Token imzalama secretları (en az 32 karakter) |
| ACCESS_TOKEN_TTL_SECONDS | Access token ömrü (varsayılan 900) |
| REFRESH_TOKEN_TTL_DAYS | Refresh token / session ömrü (varsayılan 7) |
| API_PORT | API portu (varsayılan 4000) |
| BCRYPT_ROUNDS | Parola hash maliyeti (varsayılan 12) |
| RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX | Rate limit ayarları |
| ACCOUNT_LOCK_MAX_ATTEMPTS, ACCOUNT_LOCK_MINUTES | Hesap kilitleme ayarları |
| CORS_ORIGINS | İzinli originler (virgülle ayrılmış) |

Frontend: `frontend/.env` → `VITE_API_BASE_URL=http://localhost:4000/api`

Environment zod ile doğrulanır; eksik/geçersiz değer varsa backend başlamaz.

## Varsayılan Portlar

- Backend API: `4000`
- Frontend (Vite dev): `5173`

## Ana API Endpointleri

```
POST   /api/auth/login            POST /api/auth/refresh
POST   /api/auth/logout           GET  /api/auth/me
PUT    /api/auth/change-password

GET/POST /api/users               PUT /api/users/:id
PUT /api/users/:id/password|status|roles

GET/POST /api/departments         PUT/DELETE /api/departments/:id
GET/POST /api/roles               PUT/DELETE /api/roles/:id
PUT /api/roles/:id/permissions    GET /api/permissions

GET/POST /api/applications        PUT/DELETE /api/applications/:id
PUT /api/applications/:id/access/roles|access/users|permissions|overrides
POST /api/applications/:id/launch

GET /api/notifications            POST /api/notifications
PUT /api/notifications/:id/read-toggle  PUT /api/notifications/read-all
DELETE /api/notifications/:id

GET /api/sessions  GET /api/sessions/me
DELETE /api/sessions/:id  DELETE /api/sessions/revoke-others

GET /api/audit-logs  GET /api/audit-logs/:id
GET /api/dashboard/metrics
```

## Permission Modeli

- Permission kodları `resource.action` formatındadır (örn. `users.create`).
- Roller permission setleri taşır; kullanıcılar rollere atanır.
- Alias kodları (`users.manage`, `applications.manage`, ...) hem backend hem frontend tarafında ortak tanımla alt permissionlara genişletilir.
- Sistem rolleri: `PlatformYoneticisi` (tüm yetkiler, korumalı) ve `ITEkibi`.
- Nihai yetki kararı her istekte güncel DB verisine göre verilir; access token içindeki claimlere güvenilmez.

## Uygulama Erişimi vs. Scope Yetkisi

Bu iki kavram ayrı tablolarda ve ayrı ekranlarda yönetilir:

1. **Dashboard erişimi** — kullanıcı uygulama kartını görür mü?
   `application_role_access`, `application_user_access`, `user_application_overrides`
   Öncelik: kullanıcı deny override → kullanıcı allow override → direkt kullanıcı erişimi → rol erişimi → varsayılan deny.
2. **Uygulama içi scope yetkisi** — kullanıcı hedef uygulamada ne yapabilir?
   `application_permission_grants` (`view`, `edit`, `delete`, `admin`; role veya kullanıcıya verilebilir).

## Güvenlik Notları

- Parolalar bcrypt ile hashlenir; hiçbir log veya response içinde yer almaz.
- Refresh tokenlar yalnız SHA-256 hash olarak saklanır; rotation zorunludur ve token reuse durumunda tüm token ailesi revoke edilir.
- Sessionlar DB'de takip edilir; revoke edilen veya süresi dolan session, geçerli access token olsa bile reddedilir.
- Pasifleştirilen kullanıcının tüm sessionları revoke edilir ve yeni istekleri reddedilir.
- Tüm SQL sorguları parameterized'dır; sorting whitelist kullanılır.
- Audit loglar append-only'dir; hassas alanlar otomatik redact edilir.
- Frontend buton gizleme yalnız UX içindir; asıl güvenlik sınırı backend permission middleware'idir.

Ayrıntılı mimari için `COMPLETE_PROJECT_GUIDE.md` dosyasına bakın.
