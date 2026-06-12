import { ReactNode } from "react";
import { Alert, Container } from "@mantine/core";
import { IconLock } from "@tabler/icons-react";
import { useAuth } from "./AuthProvider";

/**
 * Route seviyesinde permission koruması.
 * Yetki yoksa erişim reddedildi mesajı gösterilir.
 */
export function RequirePermission({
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

  if (!allowed) {
    return (
      <Container size="sm" mt="xl">
        <Alert color="red" icon={<IconLock size={18} />} title="Erişim reddedildi">
          Bu sayfayı görüntülemek için gerekli yetkiniz bulunmuyor.
        </Alert>
      </Container>
    );
  }

  return <>{children}</>;
}
