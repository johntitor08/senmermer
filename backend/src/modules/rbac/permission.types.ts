export interface PermissionDefinition {
  code: string;
  resource: string;
  action: string;
  description: string;
}

export type PermissionCode = string;

export const APP_SCOPES = ["view", "edit", "delete", "admin"] as const;
export type AppScope = (typeof APP_SCOPES)[number];

export const SYSTEM_ROLE_PLATFORM_ADMIN = "PlatformYoneticisi";
export const SYSTEM_ROLE_IT_TEAM = "ITEkibi";
