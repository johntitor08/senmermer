import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Divider,
  Group,
  Modal,
  MultiSelect,
  Select,
  Stack,
  Tabs,
  Text,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle, IconTrash } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import {
  ApplicationAdminDto,
  AppScope,
  RoleDto,
  UserDto,
} from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";

const SCOPES: AppScope[] = ["view", "edit", "delete", "admin"];

interface OverrideRow {
  userId: string;
  accessType: "allow" | "deny";
  reason: string;
}

/**
 * Kontrol paneli erişimi (kim görür) ile uygulama içi kapsam yetkileri
 * (kim ne yapar) ayrı sekmelerde yönetilir.
 */
export function ApplicationAccessModal({
  application,
  roles,
  users,
  onClose,
  onSaved,
}: {
  application: ApplicationAdminDto | null;
  roles: RoleDto[];
  users: UserDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { hasPermission } = useAuth();
  const [accessRoleCodes, setAccessRoleCodes] = useState<string[]>([]);
  const [accessUserIds, setAccessUserIds] = useState<string[]>([]);
  const [scopeState, setScopeState] = useState<
    Record<AppScope, { roleCodes: string[]; userIds: string[] }>
  >({
    view: { roleCodes: [], userIds: [] },
    edit: { roleCodes: [], userIds: [] },
    delete: { roleCodes: [], userIds: [] },
    admin: { roleCodes: [], userIds: [] },
  });
  const [overrides, setOverrides] = useState<OverrideRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (application) {
      setAccessRoleCodes(application.accessRoleCodes);
      setAccessUserIds(application.accessUserIds);
      setScopeState({
        view: { ...application.permissions.view },
        edit: { ...application.permissions.edit },
        delete: { ...application.permissions.delete },
        admin: { ...application.permissions.admin },
      });
      setOverrides(
        application.overrides.map((o) => ({
          userId: o.userId,
          accessType: o.accessType,
          reason: o.reason ?? "",
        }))
      );
      setError(null);
    }
  }, [application]);

  const roleOptions = roles
    .filter((r) => r.isActive)
    .map((r) => ({ value: r.code, label: `${r.name} (${r.code})` }));
  const userOptions = users.map((u) => ({
    value: u.id,
    label: `${u.displayName} (${u.username})`,
  }));

  const handleSave = async () => {
    if (!application) return;
    setSubmitting(true);
    setError(null);
    try {
      if (hasPermission("applications.roles.assign")) {
        await api.put(`/applications/${application.id}/access/roles`, {
          roleCodes: accessRoleCodes,
        });
      }
      if (hasPermission("applications.users.assign")) {
        await api.put(`/applications/${application.id}/access/users`, {
          userIds: accessUserIds,
        });
        await api.put(`/applications/${application.id}/overrides`, {
          overrides: overrides
            .filter((o) => o.userId)
            .map((o) => ({
              userId: o.userId,
              accessType: o.accessType,
              reason: o.reason.trim() || null,
            })),
        });
      }
      if (hasPermission("applications.permissions.assign")) {
        await api.put(`/applications/${application.id}/permissions`, scopeState);
      }
      notifications.show({ color: "green", message: "Erişim ayarları kaydedildi." });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Kayıt sırasında hata oluştu.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      opened={application != null}
      onClose={onClose}
      title={`Erişim Yönetimi: ${application?.name ?? ""}`}
      centered
      size="xl"
    >
      <Stack>
        {error ? (
          <Alert color="red" icon={<IconAlertCircle size={16} />}>
            {error}
          </Alert>
        ) : null}

        <Tabs defaultValue="dashboard">
          <Tabs.List>
            <Tabs.Tab value="dashboard">Kontrol Paneli Erişimi</Tabs.Tab>
            {hasPermission("applications.permissions.assign") ? (
              <Tabs.Tab value="scopes">Kapsam Yetkileri</Tabs.Tab>
            ) : null}
            {hasPermission("applications.users.assign") ? (
              <Tabs.Tab value="overrides">Özel Kurallar</Tabs.Tab>
            ) : null}
          </Tabs.List>

          <Tabs.Panel value="dashboard" pt="md">
            <Stack>
              <Text size="sm" c="dimmed">
                Bu uygulamayı kontrol panelinde kimlerin göreceğini belirler. Uygulama içi
                işlem yetkisi ayrıdır.
              </Text>
              {hasPermission("applications.roles.assign") ? (
                <MultiSelect
                  label="Erişim verilen roller"
                  searchable
                  data={roleOptions}
                  value={accessRoleCodes}
                  onChange={setAccessRoleCodes}
                />
              ) : null}
              {hasPermission("applications.users.assign") ? (
                <MultiSelect
                  label="Direkt erişim verilen kullanıcılar"
                  searchable
                  data={userOptions}
                  value={accessUserIds}
                  onChange={setAccessUserIds}
                />
              ) : null}
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="scopes" pt="md">
            <Stack>
              <Text size="sm" c="dimmed">
                Hedef uygulama içinde kimin hangi işlemi (görüntüleme/düzenleme/silme/yönetim)
                yapabileceğini belirler.
              </Text>
              {SCOPES.map((scope) => (
                <div key={scope}>
                  <Divider label={scope.toUpperCase()} mb="xs" />
                  <Group grow align="flex-start">
                    <MultiSelect
                      label="Roller"
                      searchable
                      data={roleOptions}
                      value={scopeState[scope].roleCodes}
                      onChange={(value) =>
                        setScopeState((prev) => ({
                          ...prev,
                          [scope]: { ...prev[scope], roleCodes: value },
                        }))
                      }
                    />
                    <MultiSelect
                      label="Kullanıcılar"
                      searchable
                      data={userOptions}
                      value={scopeState[scope].userIds}
                      onChange={(value) =>
                        setScopeState((prev) => ({
                          ...prev,
                          [scope]: { ...prev[scope], userIds: value },
                        }))
                      }
                    />
                  </Group>
                </div>
              ))}
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="overrides" pt="md">
            <Stack>
              <Text size="sm" c="dimmed">
                Kullanıcıya özel izin/verme engelleme kuralları. Engelleme her zaman önceliklidir.
              </Text>
              {overrides.map((override, index) => (
                <Group key={index} align="flex-end" wrap="nowrap">
                  <Select
                    label="Kullanıcı"
                    searchable
                    data={userOptions}
                    value={override.userId || null}
                    onChange={(value) =>
                      setOverrides((prev) =>
                        prev.map((o, i) => (i === index ? { ...o, userId: value ?? "" } : o))
                      )
                    }
                    style={{ flex: 2 }}
                  />
                  <Select
                    label="Tür"
                    data={[
                      { value: "allow", label: "İzin ver" },
                      { value: "deny", label: "Engelle" },
                    ]}
                    value={override.accessType}
                    onChange={(value) =>
                      setOverrides((prev) =>
                        prev.map((o, i) =>
                          i === index
                            ? { ...o, accessType: (value as "allow" | "deny") ?? "allow" }
                            : o
                        )
                      )
                    }
                    style={{ flex: 1 }}
                  />
                  <TextInput
                    label="Gerekçe"
                    value={override.reason}
                    onChange={(e) =>
                      setOverrides((prev) =>
                        prev.map((o, i) =>
                          i === index ? { ...o, reason: e.currentTarget.value } : o
                        )
                      )
                    }
                    style={{ flex: 2 }}
                  />
                  <Button
                    variant="subtle"
                    color="red"
                    onClick={() =>
                      setOverrides((prev) => prev.filter((_, i) => i !== index))
                    }
                  >
                    <IconTrash size={16} />
                  </Button>
                </Group>
              ))}
              <Button
                variant="light"
                onClick={() =>
                  setOverrides((prev) => [
                    ...prev,
                    { userId: "", accessType: "deny", reason: "" },
                  ])
                }
              >
                Özel Kural Ekle
              </Button>
            </Stack>
          </Tabs.Panel>
        </Tabs>

        <Group justify="flex-end">
          <Button variant="default" onClick={onClose} disabled={submitting}>
            Vazgeç
          </Button>
          <Button onClick={() => void handleSave()} loading={submitting}>
            Kaydet
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
