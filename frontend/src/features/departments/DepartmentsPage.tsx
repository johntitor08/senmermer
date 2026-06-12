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
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconEdit, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { DepartmentDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";
import { LoadingState } from "../../shared/ui/LoadingState";
import { EmptyState } from "../../shared/ui/EmptyState";
import { PermissionGuard } from "../../shared/ui/PermissionGuard";
import { ConfirmDialog } from "../../shared/ui/ConfirmDialog";
import {
  DATA_TABLE_ACTIONS_CELL_CLASS,
  DataTableScroll,
} from "../../shared/ui/DataTableScroll";
import { DepartmentFormModal } from "./DepartmentFormModal";

const PAGE_SIZE = 20;

export function DepartmentsPage() {
  const { hasPermission } = useAuth();
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [allDepartments, setAllDepartments] = useState<DepartmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");

  const [formOpened, setFormOpened] = useState(false);
  const [editing, setEditing] = useState<DepartmentDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DepartmentDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
        includeInactive: "true",
      });
      if (search.trim()) params.set("search", search.trim());
      const result = await api.get<DepartmentDto[]>(`/departments?${params.toString()}`);
      setDepartments(result.data);
      setTotalPages(result.meta.pagination?.totalPages ?? 1);

      const allResult = await api.get<DepartmentDto[]>(
        "/departments?page=1&pageSize=100&includeInactive=true"
      );
      setAllDepartments(allResult.data);
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Departmanlar yüklenemedi.",
      });
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!hasPermission("departments.delete")) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/departments/${deleteTarget.id}`);
      notifications.show({ color: "green", message: "Departman silindi." });
      setDeleteTarget(null);
      await loadDepartments();
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Departman silinemedi.",
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Departmanlar</Title>
        <PermissionGuard permission="departments.create">
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              setEditing(null);
              setFormOpened(true);
            }}
          >
            Departman Ekle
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
      ) : departments.length === 0 ? (
        <EmptyState title="Departman bulunamadı" />
      ) : (
        <Paper withBorder radius="md">
          <DataTableScroll minWidth={960}>
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Ad</Table.Th>
                  <Table.Th>Kod</Table.Th>
                  <Table.Th>Üst Departman</Table.Th>
                  <Table.Th>Kullanıcı</Table.Th>
                  <Table.Th>Durum</Table.Th>
                  <Table.Th className={DATA_TABLE_ACTIONS_CELL_CLASS}>İşlemler</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {departments.map((department) => (
                  <Table.Tr key={department.id}>
                    <Table.Td>{department.name}</Table.Td>
                    <Table.Td>
                      <Badge variant="light" size="sm">
                        {department.code}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{department.parentDepartmentName ?? "-"}</Table.Td>
                    <Table.Td>{department.userCount}</Table.Td>
                    <Table.Td>
                      <Badge color={department.isActive ? "green" : "gray"} size="sm">
                        {department.isActive ? "Aktif" : "Pasif"}
                      </Badge>
                    </Table.Td>
                    <Table.Td className={DATA_TABLE_ACTIONS_CELL_CLASS}>
                      <Group gap={4} wrap="nowrap">
                        <PermissionGuard permission="departments.update">
                          <Tooltip label="Düzenle">
                            <ActionIcon
                              variant="subtle"
                              onClick={() => {
                                setEditing(department);
                                setFormOpened(true);
                              }}
                            >
                              <IconEdit size={16} />
                            </ActionIcon>
                          </Tooltip>
                        </PermissionGuard>
                        <PermissionGuard permission="departments.delete">
                          <Tooltip label="Sil">
                            <ActionIcon
                              variant="subtle"
                              color="red"
                              onClick={() => setDeleteTarget(department)}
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

      <DepartmentFormModal
        opened={formOpened}
        department={editing}
        departments={allDepartments}
        onClose={() => setFormOpened(false)}
        onSaved={() => {
          setFormOpened(false);
          void loadDepartments();
        }}
      />

      <ConfirmDialog
        opened={deleteTarget != null}
        title="Departmanı sil"
        message={`${deleteTarget?.name ?? ""} kalıcı olarak silinecek. Devam edilsin mi?`}
        confirmLabel="Sil"
        loading={deleteBusy}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </Stack>
  );
}
