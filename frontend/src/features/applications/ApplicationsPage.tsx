import { useCallback, useEffect, useState } from "react";
import {
  ActionIcon,
  Avatar,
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
import { IconEdit, IconPlus, IconSearch, IconShieldCog, IconTrash } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { ApplicationAdminDto, RoleDto, UserDto } from "../../shared/api/api.types";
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
import { ApplicationFormModal } from "./ApplicationFormModal";
import { ApplicationAccessModal } from "./ApplicationAccessModal";

const PAGE_SIZE = 20;

export function ApplicationsPage() {
  const { hasPermission } = useAuth();
  const [applications, setApplications] = useState<ApplicationAdminDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");

  const [formOpened, setFormOpened] = useState(false);
  const [editing, setEditing] = useState<ApplicationAdminDto | null>(null);
  const [accessTarget, setAccessTarget] = useState<ApplicationAdminDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApplicationAdminDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      const result = await api.get<{ mode: string; applications: ApplicationAdminDto[] }>(
        `/applications?${params.toString()}`
      );
      setApplications(result.data.applications);
      setTotalPages(result.meta.pagination?.totalPages ?? 1);
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Uygulamalar yüklenemedi.",
      });
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  const loadLookups = useCallback(async () => {
    try {
      if (hasPermission("roles.read")) {
        const result = await api.get<RoleDto[]>("/roles?page=1&pageSize=100");
        setRoles(result.data);
      }
      if (hasPermission("users.read")) {
        const result = await api.get<UserDto[]>("/users?page=1&pageSize=100");
        setUsers(result.data);
      }
    } catch {
      // lookup hataları sayfayı engellemez
    }
  }, [hasPermission]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!hasPermission("applications.delete")) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/applications/${deleteTarget.id}`);
      notifications.show({ color: "green", message: "Uygulama silindi." });
      setDeleteTarget(null);
      await loadApplications();
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Uygulama silinemedi.",
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Uygulama Yönetimi</Title>
        <PermissionGuard permission="applications.create">
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              setEditing(null);
              setFormOpened(true);
            }}
          >
            Uygulama Ekle
          </Button>
        </PermissionGuard>
      </Group>

      <TextInput
        placeholder="Ara (ad veya uygulama anahtarı)"
        leftSection={<IconSearch size={16} />}
        value={search}
        onChange={(e) => {
          setSearch(e.currentTarget.value);
          setPage(1);
        }}
      />

      {loading ? (
        <LoadingState />
      ) : applications.length === 0 ? (
        <EmptyState title="Uygulama bulunamadı" />
      ) : (
        <Paper withBorder radius="md">
          <DataTableScroll minWidth={1120}>
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th className={DATA_TABLE_PRIMARY_CELL_CLASS}>Uygulama</Table.Th>
                  <Table.Th>Uygulama Anahtarı</Table.Th>
                  <Table.Th>Erişim Rolleri</Table.Th>
                  <Table.Th>Direkt Kullanıcı</Table.Th>
                  <Table.Th>Durum</Table.Th>
                  <Table.Th className={DATA_TABLE_ACTIONS_CELL_CLASS}>İşlemler</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {applications.map((application) => (
                  <Table.Tr key={application.id}>
                    <Table.Td className={DATA_TABLE_PRIMARY_CELL_CLASS}>
                      <Group wrap="nowrap" gap="sm">
                        <Avatar src={application.iconUrl} size="sm" radius="sm" color="blue">
                          {application.name.slice(0, 1).toUpperCase()}
                        </Avatar>
                        <div>
                          <Text size="sm" fw={500}>
                            {application.name}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {application.launchUrl}
                          </Text>
                        </div>
                      </Group>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" size="sm">
                        {application.appKey}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Group gap={4}>
                        {application.accessRoleCodes.length === 0 ? (
                          <Text size="xs" c="dimmed">
                            -
                          </Text>
                        ) : (
                          application.accessRoleCodes.map((roleCode) => (
                            <Badge key={roleCode} size="xs" variant="outline">
                              {roleCode}
                            </Badge>
                          ))
                        )}
                      </Group>
                    </Table.Td>
                    <Table.Td>{application.accessUserIds.length}</Table.Td>
                    <Table.Td>
                      <Badge color={application.isActive ? "green" : "gray"} size="sm">
                        {application.isActive ? "Aktif" : "Pasif"}
                      </Badge>
                    </Table.Td>
                    <Table.Td className={DATA_TABLE_ACTIONS_CELL_CLASS}>
                      <Group gap={4} wrap="nowrap">
                        <PermissionGuard permission="applications.update">
                          <Tooltip label="Düzenle">
                            <ActionIcon
                              variant="subtle"
                              onClick={() => {
                                setEditing(application);
                                setFormOpened(true);
                              }}
                            >
                              <IconEdit size={16} />
                            </ActionIcon>
                          </Tooltip>
                        </PermissionGuard>
                        <PermissionGuard
                          anyOf={[
                            "applications.roles.assign",
                            "applications.users.assign",
                            "applications.permissions.assign",
                          ]}
                        >
                          <Tooltip label="Erişim ve kapsam yönetimi">
                            <ActionIcon
                              variant="subtle"
                              color="violet"
                              onClick={() => setAccessTarget(application)}
                            >
                              <IconShieldCog size={16} />
                            </ActionIcon>
                          </Tooltip>
                        </PermissionGuard>
                        <PermissionGuard permission="applications.delete">
                          <Tooltip label="Sil">
                            <ActionIcon
                              variant="subtle"
                              color="red"
                              onClick={() => setDeleteTarget(application)}
                            >
                              <IconTrash size={16} />
                            </ActionIcon>
                          </Tooltip>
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

      <ApplicationFormModal
        opened={formOpened}
        application={editing}
        onClose={() => setFormOpened(false)}
        onSaved={() => {
          setFormOpened(false);
          void loadApplications();
        }}
      />

      <ApplicationAccessModal
        application={accessTarget}
        roles={roles}
        users={users}
        onClose={() => setAccessTarget(null)}
        onSaved={() => {
          setAccessTarget(null);
          void loadApplications();
        }}
      />

      <ConfirmDialog
        opened={deleteTarget != null}
        title="Uygulamayı sil"
        message={`${deleteTarget?.name ?? ""} kalıcı olarak silinecek. Devam edilsin mi?`}
        confirmLabel="Sil"
        loading={deleteBusy}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </Stack>
  );
}
