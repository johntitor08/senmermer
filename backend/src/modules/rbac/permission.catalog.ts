import { PermissionDefinition } from "./permission.types";

/**
 * Platform permission katalogu.
 * Bootstrap bu katalogdan permission tablosunu üretir.
 */
export const PERMISSION_CATALOG: PermissionDefinition[] = [
  { code: "dashboard.read", resource: "dashboard", action: "read", description: "Dashboard görüntüleme" },

  { code: "users.read", resource: "users", action: "read", description: "Kullanıcıları görüntüleme" },
  { code: "users.create", resource: "users", action: "create", description: "Kullanıcı oluşturma" },
  { code: "users.update", resource: "users", action: "update", description: "Kullanıcı güncelleme" },
  { code: "users.status.update", resource: "users", action: "status.update", description: "Kullanıcı durumunu güncelleme" },
  { code: "users.roles.assign", resource: "users", action: "roles.assign", description: "Kullanıcıya rol atama" },
  { code: "users.password.update", resource: "users", action: "password.update", description: "Kullanıcı parolası belirleme" },
  { code: "users.delete", resource: "users", action: "delete", description: "Kullanıcı silme" },

  { code: "departments.read", resource: "departments", action: "read", description: "Departmanları görüntüleme" },
  { code: "departments.create", resource: "departments", action: "create", description: "Departman oluşturma" },
  { code: "departments.update", resource: "departments", action: "update", description: "Departman güncelleme" },
  { code: "departments.delete", resource: "departments", action: "delete", description: "Departman silme/pasifleştirme" },

  { code: "roles.read", resource: "roles", action: "read", description: "Rolleri görüntüleme" },
  { code: "roles.create", resource: "roles", action: "create", description: "Rol oluşturma" },
  { code: "roles.update", resource: "roles", action: "update", description: "Rol güncelleme" },
  { code: "roles.delete", resource: "roles", action: "delete", description: "Rol silme/pasifleştirme" },
  { code: "roles.permissions.assign", resource: "roles", action: "permissions.assign", description: "Role permission atama" },

  { code: "applications.read", resource: "applications", action: "read", description: "Uygulamaları yönetim görünümünde görüntüleme" },
  { code: "applications.create", resource: "applications", action: "create", description: "Uygulama oluşturma" },
  { code: "applications.update", resource: "applications", action: "update", description: "Uygulama güncelleme" },
  { code: "applications.delete", resource: "applications", action: "delete", description: "Uygulama silme/pasifleştirme" },
  { code: "applications.roles.assign", resource: "applications", action: "roles.assign", description: "Uygulamaya rol erişimi atama" },
  { code: "applications.users.assign", resource: "applications", action: "users.assign", description: "Uygulamaya kullanıcı erişimi atama" },
  { code: "applications.permissions.assign", resource: "applications", action: "permissions.assign", description: "Uygulama scope grantleri atama" },

  { code: "notifications.read", resource: "notifications", action: "read", description: "Bildirimleri görüntüleme" },
  { code: "notifications.create", resource: "notifications", action: "create", description: "Bildirim oluşturma" },
  { code: "notifications.manage", resource: "notifications", action: "manage", description: "Bildirim yönetimi" },

  { code: "audit.read", resource: "audit", action: "read", description: "Audit loglarını görüntüleme" },

  { code: "sessions.read", resource: "sessions", action: "read", description: "Tüm sessionları görüntüleme" },
  { code: "sessions.revoke", resource: "sessions", action: "revoke", description: "Session revoke etme" },
];

export const ALL_PERMISSION_CODES: string[] = PERMISSION_CATALOG.map((p) => p.code);
