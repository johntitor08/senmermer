/**
 * Sistem rol kodu.
 * Backend tarafında modules/rbac/permission.types.ts içindeki
 * SYSTEM_ROLE_PLATFORM_ADMIN sabitiyle birebir aynı olmalıdır.
 */
export const SYSTEM_ROLE_PLATFORM_ADMIN = "PlatformYoneticisi";

/**
 * Permission alias katalogu.
 * Backend tarafında modules/rbac/permission.aliases.ts içinde birebir aynı tanım bulunur.
 * Değişiklik yapılırsa iki taraf birlikte güncellenmelidir.
 */
export const PERMISSION_ALIASES: Record<string, string[]> = {
  "users.manage": [
    "users.read",
    "users.create",
    "users.update",
    "users.status.update",
    "users.roles.assign",
    "users.password.update",
    "users.delete",
  ],
  "departments.manage": [
    "departments.read",
    "departments.create",
    "departments.update",
    "departments.delete",
  ],
  "roles.manage": [
    "roles.read",
    "roles.create",
    "roles.update",
    "roles.delete",
    "roles.permissions.assign",
  ],
  "applications.manage": [
    "applications.read",
    "applications.create",
    "applications.update",
    "applications.delete",
    "applications.roles.assign",
    "applications.users.assign",
    "applications.permissions.assign",
  ],
  "notifications.manage": [
    "notifications.read",
    "notifications.create",
    "notifications.manage",
  ],
  "sessions.manage": ["sessions.read", "sessions.revoke"],
};

export function expandPermissions(codes: string[]): string[] {
  const result = new Set<string>();
  for (const code of codes) {
    result.add(code);
    const expansion = PERMISSION_ALIASES[code];
    if (expansion) {
      for (const expanded of expansion) {
        result.add(expanded);
      }
    }
  }
  return Array.from(result).sort();
}
