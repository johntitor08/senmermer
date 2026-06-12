import { useCallback, useEffect, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Pagination,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconEdit,
  IconKey,
  IconLockOpen,
  IconPlus,
  IconSearch,
  IconUserOff,
  IconUserUp,
} from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { DepartmentDto, RoleDto, UserDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";
import { LoadingState } from "../../shared/ui/LoadingState";
import { EmptyState } from "../../shared/ui/EmptyState";
import { PermissionGuard } from "../../shared/ui/PermissionGuard";
import { ConfirmDialog } from "../../shared/ui/ConfirmDialog";
import { UserFormModal } from "./UserFormModal";
import { UserPasswordModal } from "./UserPasswordModal";

const PAGE_SIZE = 20;

export function UsersPage() {
  const { hasPermission } = useAuth();
  const [users, setUsers] = useState<UserDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [departmentFilter, setDepartmentFilter] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string | null>(null);

  const [formOpened, setFormOpened] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDto | null>(null);
  const [passwordUser, setPasswordUser] = useState<UserDto | null>(null);
  const [statusTarget, setStatusTarget] = useState<UserDto | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (departmentFilter) params.set("departmentId", departmentFilter);
      if (roleFilter) params.set("roleCode", roleFilter);
      const result = await api.get<UserDto[]>(`/users?${params.toString()}`);
      setUsers(result.data);
      setTotalPages(result.meta.pagination?.totalPages ?? 1);
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Kullanıcılar yüklenemedi.",
      });
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, departmentFilter, roleFilter]);

  const loadLookups = useCallback(async () => {
    try {
      if (hasPermission("departments.read")) {
        const result = await api.get<DepartmentDto[]>("/departments?page=1&pageSize=100");
        setDepartments(result.data);
      }
      if (hasPermission("roles.read")) {
        const result = await api.get<RoleDto[]>("/roles?page=1&pageSize=100");
        setRoles(result.data);
      }
    } catch {
      // lookup yüklenemese de sayfa çalışır
    }
  }, [hasPermission]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  const toggleStatus = async () => {
    if (!statusTarget) return;
    // Submit handler içinde de permission kontrolü yapılır.
    if (!hasPermission("users.status.update")) return;
    setStatusBusy(true);
    try {
      const newStatus = statusTarget.status === "active" ? "inactive" : "active";
      await api.put(`/users/${statusTarget.id}/status`, { status: newStatus, unlock: false });
      notifications.show({ color: "green", message: "Kullanıcı durumu güncellendi." });
      setStatusTarget(null);
      await loadUsers();
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Durum güncellenemedi.",
      });
    } finally {
      setStatusBusy(false);
    }
  };

  const unlockUser = async (user: UserDto) => {
    if (!hasPermission("users.status.update")) return;
    try {
      await api.put(`/users/${user.id}/status`, { status: "active", unlock: true });
      notifications.show({ color: "green", message: "Hesap kilidi kaldırıldı." });
      await loadUsers();
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Kilit kaldırılamadı.",
      });
    }
  };

  const isLocked = (user: UserDto) =>
    user.lockedUntilAt != null && new Date(user.lockedUntilAt).getTime() > Date.now();

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Kullanıcılar</Title>
        <PermissionGuard permission="users.create">
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              setEditingUser(null);
              setFormOpened(true);
            }}
          >
            Kullanıcı Ekle
          </Button>
        </PermissionGuard>
      </Group>

      <Paper withBorder p="md" radius="md">
        <Group>
          <TextInput
            placeholder="Ara (kullanıcı adı, ad, e-posta)"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => {
              setSearch(e.currentTarget.value);
              setPage(1);
            }}
            style={{ flex: 1, minWidth: 200 }}
          />
          <Select
            placeholder="Durum"
            clearable
            data={[
              { value: "active", label: "Aktif" },
              { value: "inactive", label: "Pasif" },
              { value: "locked", label: "Kilitli" },
            ]}
            value={statusFilter}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          />
          <Select
            placeholder="Departman"
            clearable
            searchable
            data={departments.map((d) => ({ value: d.id, label: d.name }))}
            value={departmentFilter}
            onChange={(v) => {
              setDepartmentFilter(v);
              setPage(1);
            }}
          />
          <Select
            placeholder="Rol"
            clearable
            searchable
            data={roles.map((r) => ({ value: r.code, label: r.name }))}
            value={roleFilter}
            onChange={(v) => {
              setRoleFilter(v);
              setPage(1);
            }}
          />
        </Group>
      </Paper>

      {loading ? (
        <LoadingState />
      ) : users.length === 0 ? (
        <EmptyState title="Kullanıcı bulunamadı" />
      ) : (
        <Paper withBorder radius="md">
          <Table.ScrollContainer minWidth={900}>
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Kullanıcı</Table.Th>
                  <Table.Th>Departman</Table.Th>
                  <Table.Th>Roller</Table.Th>
                  <Table.Th>Durum</Table.Th>
                  <Table.Th>Son giriş</Table.Th>
                  <Table.Th>Son uygulama</Table.Th>
                  <Table.Th>İşlemler</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {users.map((user) => (
                  <Table.Tr key={user.id}>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {user.displayName}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {user.username}
                        {user.email ? ` · ${user.email}` : ""}
                      </Text>
                    </Table.Td>
                    <Table.Td>{user.departmentName ?? "-"}</Table.Td>
                    <Table.Td>
                      <Group gap={4}>
                        {user.roles.map((role) => (
                          <Badge key={role} size="xs" variant="light">
                            {role}
                          </Badge>
                        ))}
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      {isLocked(user) ? (
                        <Badge color="orange" size="sm">
                          Kilitli
                        </Badge>
                      ) : user.status === "active" ? (
                        <Badge color="green" size="sm">
                          Aktif
                        </Badge>
                      ) : (
                        <Badge color="gray" size="sm">
                          Pasif
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs">
                        {user.lastLoginAt
                          ? new Date(user.lastLoginAt).toLocaleString("tr-TR")
                          : "-"}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs">{user.lastApplicationName ?? "-"}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4} wrap="nowrap">
                        <PermissionGuard permission="users.update">
                          <Tooltip label="Düzenle">
                            <ActionIcon
                              variant="subtle"
                              onClick={() => {
                                setEditingUser(user);
                                setFormOpened(true);
                              }}
                            >
                              <IconEdit size={16} />
                            </ActionIcon>
                          </Tooltip>
                        </PermissionGuard>
                        <PermissionGuard permission="users.password.update">
                          <Tooltip label="Parola değiştir">
                            <ActionIcon variant="subtle" onClick={() => setPasswordUser(user)}>
                              <IconKey size={16} />
                            </ActionIcon>
                          </Tooltip>
                        </PermissionGuard>
                        <PermissionGuard permission="users.status.update">
                          {isLocked(user) ? (
                            <Tooltip label="Kilidi kaldır">
                              <ActionIcon
                                variant="subtle"
                                color="orange"
                                onClick={() => void unlockUser(user)}
                              >
                                <IconLockOpen size={16} />
                              </ActionIcon>
                            </Tooltip>
                          ) : null}
                          <Tooltip
                            label={user.status === "active" ? "Pasifleştir" : "Aktifleştir"}
                          >
                            <ActionIcon
                              variant="subtle"
                              color={user.status === "active" ? "red" : "green"}
                              onClick={() => setStatusTarget(user)}
                            >
                              {user.status === "active" ? (
                                <IconUserOff size={16} />
                              ) : (
                                <IconUserUp size={16} />
                              )}
                            </ActionIcon>
                          </Tooltip>
                        </PermissionGuard>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Paper>
      )}

      {totalPages > 1 ? (
        <Group justify="center">
          <Pagination value={page} onChange={setPage} total={totalPages} />
        </Group>
      ) : null}

      <UserFormModal
        opened={formOpened}
        user={editingUser}
        departments={departments}
        roles={roles}
        onClose={() => setFormOpened(false)}
        onSaved={() => {
          setFormOpened(false);
          void loadUsers();
        }}
      />

      <UserPasswordModal
        user={passwordUser}
        onClose={() => setPasswordUser(null)}
        onSaved={() => setPasswordUser(null)}
      />

      <ConfirmDialog
        opened={statusTarget != null}
        title={statusTarget?.status === "active" ? "Kullanıcıyı pasifleştir" : "Kullanıcıyı aktifleştir"}
        message={
          statusTarget?.status === "active"
            ? `${statusTarget?.displayName} pasifleştirilecek ve tüm oturumları sonlandırılacak. Devam edilsin mi?`
            : `${statusTarget?.displayName} yeniden aktifleştirilecek. Devam edilsin mi?`
        }
        confirmLabel={statusTarget?.status === "active" ? "Pasifleştir" : "Aktifleştir"}
        confirmColor={statusTarget?.status === "active" ? "red" : "green"}
        loading={statusBusy}
        onConfirm={() => void toggleStatus()}
        onCancel={() => setStatusTarget(null)}
      />
    </Stack>
  );
}
