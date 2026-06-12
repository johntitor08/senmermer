import { FormEvent, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Divider,
  Group,
  Modal,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { PermissionCatalogDto, RoleDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";
import { SYSTEM_ROLE_PLATFORM_ADMIN } from "../../shared/auth/permissions";

const ROLE_CODE_REGEX = /^[A-Za-z][A-Za-z0-9_]*$/;

function sameStringSet(a: string[], b: string[]): boolean {
  return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
}

const RESOURCE_LABELS: Record<string, string> = {
  dashboard: "Kontrol Paneli",
  users: "Kullanıcılar",
  departments: "Departmanlar",
  roles: "Roller",
  applications: "Uygulamalar",
  notifications: "Bildirimler",
  sessions: "Oturumlar",
  audit: "Denetim",
};

export function RoleFormModal({
  opened,
  role,
  catalog,
  onClose,
  onSaved,
}: {
  opened: boolean;
  role: RoleDto | null;
  catalog: PermissionCatalogDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { hasPermission } = useAuth();
  const isEdit = role != null;
  const isProtected = role?.code === SYSTEM_ROLE_PLATFORM_ADMIN;

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (opened) {
      setCode(role?.code ?? "");
      setName(role?.name ?? "");
      setDescription(role?.description ?? "");
      setIsActive(role?.isActive ?? true);
      setSelectedPermissions(role?.permissions ?? []);
      setError(null);
    }
  }, [opened, role]);

  const togglePermission = (permissionCode: string, checked: boolean) => {
    setSelectedPermissions((prev) =>
      checked ? [...prev, permissionCode] : prev.filter((p) => p !== permissionCode)
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isEdit && !hasPermission("roles.update")) return;
    if (!isEdit && !hasPermission("roles.create")) return;

    if (!isEdit && !ROLE_CODE_REGEX.test(code)) {
      setError("Rol kodu harf ile başlamalı; yalnız harf, rakam ve alt çizgi içermelidir.");
      return;
    }
    if (!name.trim()) {
      setError("Rol adı zorunludur.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (isEdit && role) {
        await api.put(`/roles/${role.id}`, {
          name: name.trim(),
          description: description.trim() || null,
          isActive,
        });
        if (
          !isProtected &&
          hasPermission("roles.permissions.assign") &&
          JSON.stringify([...selectedPermissions].sort()) !==
            JSON.stringify([...role.permissions].sort())
        ) {
          await api.put(`/roles/${role.id}/permissions`, { permissions: selectedPermissions });
        }
        notifications.show({ color: "green", message: "Rol güncellendi." });
      } else {
        await api.post("/roles", {
          code,
          name: name.trim(),
          description: description.trim() || null,
          permissions: selectedPermissions,
        });
        notifications.show({ color: "green", message: "Rol oluşturuldu." });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Kayıt sırasında hata oluştu.");
    } finally {
      setSubmitting(false);
    }
  };

  const hasChanges =
    !isEdit ||
    name.trim() !== (role?.name ?? "") ||
    (description.trim() || null) !== (role?.description ?? null) ||
    isActive !== (role?.isActive ?? true) ||
    (!isProtected && !sameStringSet(selectedPermissions, role?.permissions ?? []));

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEdit ? "Rol Düzenle" : "Yeni Rol"}
      centered
      size="lg"
    >
      <form onSubmit={handleSubmit}>
        <Stack>
          {error ? (
            <Alert color="red" icon={<IconAlertCircle size={16} />}>
              {error}
            </Alert>
          ) : null}
          {isProtected ? (
            <Alert color="violet">
              Platform yöneticisi rolünün yetkileri değiştirilemez.
            </Alert>
          ) : null}
          <TextInput
            label="Rol kodu"
            description="Harf ile başlamalı; harf, rakam ve alt çizgi (örn: FiloYoneticisi)"
            value={code}
            onChange={(e) => setCode(e.currentTarget.value)}
            disabled={isEdit}
            required
          />
          <TextInput
            label="Rol adı"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            required
          />
          <Textarea
            label="Açıklama"
            value={description}
            onChange={(e) => setDescription(e.currentTarget.value)}
            autosize
            minRows={2}
          />
          {isEdit && !role?.isSystem ? (
            <Switch
              label="Aktif"
              checked={isActive}
              onChange={(e) => setIsActive(e.currentTarget.checked)}
            />
          ) : null}

          {catalog && !isProtected ? (
            <>
              <Divider label="Yetkiler" />
              {catalog.groups.map((group) => (
                <div key={group.resource}>
                  <Text size="sm" fw={600} mb={4}>
                    {RESOURCE_LABELS[group.resource] ?? group.resource}
                  </Text>
                  <Group gap="sm">
                    {group.permissions.map((permission) => (
                      <Checkbox
                        key={permission.code}
                        label={permission.code}
                        size="xs"
                        checked={selectedPermissions.includes(permission.code)}
                        onChange={(e) =>
                          togglePermission(permission.code, e.currentTarget.checked)
                        }
                      />
                    ))}
                  </Group>
                </div>
              ))}
              <Text size="xs" c="dimmed">
                Takma kodlar (örn. users.manage) kaydedilirken otomatik olarak alt
                yetkilere genişletilir.
              </Text>
            </>
          ) : null}

          <Group justify="flex-end">
            <Button variant="default" onClick={onClose} disabled={submitting}>
              Vazgeç
            </Button>
            <Button type="submit" loading={submitting} disabled={isEdit && !hasChanges}>
              {isEdit ? "Güncelle" : "Oluştur"}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
