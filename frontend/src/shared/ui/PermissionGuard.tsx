import { ReactNode } from "react";
import { useAuth } from "../auth/AuthProvider";

/**
 * Yetkisi olmayan kullanıcı için child hiç render edilmez
 * (disabled bırakılmaz, tamamen gizlenir).
 */
export function PermissionGuard({
  permission,
  anyOf,
  children,
}: {
  permission?: string;
  anyOf?: string[];
  children: ReactNode;
}) {
  const { hasPermission, hasAnyPermission } = useAuth();

  const allowed = permission
    ? hasPermission(permission)
    : anyOf
      ? hasAnyPermission(anyOf)
      : true;

  if (!allowed) return null;
  return <>{children}</>;
}
