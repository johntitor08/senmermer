import { useCallback, useEffect, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Pagination,
  Paper,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconEdit, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { PermissionCatalogDto, RoleDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";
import { LoadingState } from "../../shared/ui/LoadingState";
import { EmptyState } from "../../shared/ui/EmptyState";
import { PermissionGuard } from "../../shared/ui/PermissionGuard";
import { ConfirmDialog } from "../../shared/ui/ConfirmDialog";
import {
  DATA_TABLE_ACTIONS_CELL_CLASS,
  DATA_TABLE_PRIMARY_CELL_CLASS,
  DataTableScroll,
} from "../../shared/ui/DataTableScroll";
import { RoleFormModal } from "./RoleFormModal";

const PAGE_SIZE = 20;

export function RolesPage() {
  const { hasPermission } = useAuth();
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");

  const [formOpened, setFormOpened] = useState(false);
  const [editing, setEditing] = useState<RoleDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      const result = await api.get<RoleDto[]>(`/roles?${params.toString()}`);
      setRoles(result.data);
      setTotalPages(result.meta.pagination?.totalPages ?? 1);
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Roller yüklenemedi.",
      });
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  const loadCatalog = useCallback(async () => {
    try {
      const result = await api.get<PermissionCatalogDto>("/permissions");
      setCatalog(result.data);
    } catch {
      // katalog yüklenemese de liste çalışır
    }
  }, []);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!hasPermission("roles.delete")) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/roles/${deleteTarget.id}`);
      notifications.show({ color: "green", message: "Rol silindi." });
      setDeleteTarget(null);
      await loadRoles();
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Rol silinemedi.",
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Roller</Title>
        <PermissionGuard permission="roles.create">
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              setEditing(null);
              setFormOpened(true);
            }}
          >
            Rol Ekle
          </Button>
        </PermissionGuard>
      </Group>

      <TextInput
        placeholder="Ara (ad veya kod)"
        leftSection={<IconSearch size={16} />}
        value={search}
        onChange={(e) => {
          setSearch(e.currentTarget.value);
          setPage(1);
        }}
      />

      {loading ? (
        <LoadingState />
      ) : roles.length === 0 ? (
        <EmptyState title="Rol bulunamadı" />
      ) : (
        <Paper withBorder radius="md">
          <DataTableScroll minWidth={960}>
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th className={DATA_TABLE_PRIMARY_CELL_CLASS}>Rol</Table.Th>
                  <Table.Th>Kod</Table.Th>
                  <Table.Th>Yetki</Table.Th>
                  <Table.Th>Kullanıcı</Table.Th>
                  <Table.Th>Durum</Table.Th>
                  <Table.Th className={DATA_TABLE_ACTIONS_CELL_CLASS}>İşlemler</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {roles.map((role) => (
                  <Table.Tr key={role.id}>
                    <Table.Td className={DATA_TABLE_PRIMARY_CELL_CLASS}>
                      <Group gap={6}>
                        <Text size="sm" fw={500}>
                          {role.name}
                        </Text>
                        {role.isSystem ? (
                          <Badge size="xs" color="violet">
                            Sistem
                          </Badge>
                        ) : null}
                      </Group>
                      {role.description ? (
                        <Text size="xs" c="dimmed">
                          {role.description}
                        </Text>
                      ) : null}
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" size="sm">
                        {role.code}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{role.permissions.length}</Table.Td>
                    <Table.Td>{role.userCount}</Table.Td>
                    <Table.Td>
                      <Badge color={role.isActive ? "green" : "gray"} size="sm">
                        {role.isActive ? "Aktif" : "Pasif"}
                      </Badge>
                    </Table.Td>
                    <Table.Td className={DATA_TABLE_ACTIONS_CELL_CLASS}>
                      <Group gap={4} wrap="nowrap">
                        <PermissionGuard permission="roles.update">
                          <Tooltip label="Düzenle">
                            <ActionIcon
                              variant="subtle"
                              onClick={() => {
                                setEditing(role);
                                setFormOpened(true);
                              }}
                            >
                              <IconEdit size={16} />
                            </ActionIcon>
                          </Tooltip>
                        </PermissionGuard>
                        <PermissionGuard permission="roles.delete">
                          {!role.isSystem ? (
                            <Tooltip label="Sil">
                              <ActionIcon
                                variant="subtle"
                                color="red"
                                onClick={() => setDeleteTarget(role)}
                              >
                                <IconTrash size={16} />
                              </ActionIcon>
                            </Tooltip>
                          ) : null}
                        </PermissionGuard>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </DataTableScroll>
        </Paper>
      )}

      {totalPages > 1 ? (
        <Group justify="center">
          <Pagination value={page} onChange={setPage} total={totalPages} />
        </Group>
      ) : null}

      <RoleFormModal
        opened={formOpened}
        role={editing}
        catalog={catalog}
        onClose={() => setFormOpened(false)}
        onSaved={() => {
          setFormOpened(false);
          void loadRoles();
        }}
      />

      <ConfirmDialog
        opened={deleteTarget != null}
        title="Rolü sil"
        message={`${deleteTarget?.name ?? ""} kalıcı olarak silinecek. Devam edilsin mi?`}
        confirmLabel="Sil"
        loading={deleteBusy}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </Stack>
  );
}
