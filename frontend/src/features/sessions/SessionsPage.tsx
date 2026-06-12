import { useCallback, useEffect, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Pagination,
  Paper,
  Stack,
  Switch,
  Table,
  Tabs,
  Text,
  TextInput,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconLogout2, IconSearch, IconX } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { SessionDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";
import { LoadingState } from "../../shared/ui/LoadingState";
import { EmptyState } from "../../shared/ui/EmptyState";
import { ConfirmDialog } from "../../shared/ui/ConfirmDialog";
import {
  DATA_TABLE_ACTIONS_CELL_CLASS,
  DataTableScroll,
} from "../../shared/ui/DataTableScroll";
import { formatDateTime } from "../../shared/utils/date";

const PAGE_SIZE = 20;

export function SessionsPage() {
  const { hasPermission } = useAuth();
  const canSeeAll = hasPermission("sessions.read");
  const [activeTab, setActiveTab] = useState<string>("mine");
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);

  const [revokeTarget, setRevokeTarget] = useState<SessionDto | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeOthersOpen, setRevokeOthersOpen] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === "mine" || !canSeeAll) {
        const result = await api.get<SessionDto[]>(
          `/sessions/me?page=${page}&pageSize=${PAGE_SIZE}`
        );
        setSessions(result.data);
        setTotalPages(result.meta.pagination?.totalPages ?? 1);
      } else {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(PAGE_SIZE),
          activeOnly: String(activeOnly),
        });
        if (search.trim()) params.set("search", search.trim());
        const result = await api.get<SessionDto[]>(`/sessions?${params.toString()}`);
        setSessions(result.data);
        setTotalPages(result.meta.pagination?.totalPages ?? 1);
      }
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Oturumlar yüklenemedi.",
      });
    } finally {
      setLoading(false);
    }
  }, [activeTab, canSeeAll, page, search, activeOnly]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevokeBusy(true);
    try {
      await api.delete(`/sessions/${revokeTarget.id}`);
      notifications.show({ color: "green", message: "Oturum sonlandırıldı." });
      setRevokeTarget(null);
      await loadSessions();
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Oturum sonlandırılamadı.",
      });
    } finally {
      setRevokeBusy(false);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokeBusy(true);
    try {
      await api.delete("/sessions/revoke-others");
      notifications.show({ color: "green", message: "Diğer oturumlar sonlandırıldı." });
      setRevokeOthersOpen(false);
      await loadSessions();
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "İşlem başarısız.",
      });
    } finally {
      setRevokeBusy(false);
    }
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Oturumlar</Title>
        <Button
          variant="light"
          color="red"
          leftSection={<IconLogout2 size={16} />}
          onClick={() => setRevokeOthersOpen(true)}
        >
          Diğer oturumlarımı sonlandır
        </Button>
      </Group>

      {canSeeAll ? (
        <Tabs
          value={activeTab}
          onChange={(value) => {
            setActiveTab(value ?? "mine");
            setPage(1);
          }}
        >
          <Tabs.List>
            <Tabs.Tab value="mine">Oturumlarım</Tabs.Tab>
            <Tabs.Tab value="all">Tüm Oturumlar</Tabs.Tab>
          </Tabs.List>
        </Tabs>
      ) : null}

      {activeTab === "all" && canSeeAll ? (
          <Group>
            <TextInput
              placeholder="Kullanıcı ara"
              leftSection={<IconSearch size={16} />}
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setPage(1);
              }}
              style={{ flex: 1 }}
            />
            <Switch
              label="Yalnız aktifler"
              checked={activeOnly}
              onChange={(e) => {
                setActiveOnly(e.currentTarget.checked);
                setPage(1);
              }}
            />
          </Group>
      ) : null}

      {loading ? (
        <LoadingState />
      ) : sessions.length === 0 ? (
        <EmptyState title="Oturum bulunamadı" />
      ) : (
        <Paper withBorder radius="md">
          <DataTableScroll minWidth={1240}>
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Kullanıcı</Table.Th>
                  <Table.Th>IP</Table.Th>
                  <Table.Th>Cihaz / Tarayıcı</Table.Th>
                  <Table.Th>Oluşturma</Table.Th>
                  <Table.Th>Son görülme</Table.Th>
                  <Table.Th>Durum</Table.Th>
                  <Table.Th className={DATA_TABLE_ACTIONS_CELL_CLASS}>İşlemler</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {sessions.map((session) => (
                  <Table.Tr key={session.id}>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {session.displayName}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {session.username}
                      </Text>
                    </Table.Td>
                    <Table.Td>{session.ipAddress ?? "-"}</Table.Td>
                    <Table.Td>
                      <Text size="xs">
                        {session.userAgent ?? "-"}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs">
                        {formatDateTime(session.createdAt)}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs">
                        {formatDateTime(session.lastSeenAt)}
                      </Text>
                    </Table.Td>
                    <Table.Td className={DATA_TABLE_ACTIONS_CELL_CLASS}>
                      {session.isActive ? (
                        <Badge color="green" size="sm">
                          Aktif
                        </Badge>
                      ) : session.revokedAt ? (
                        <Badge color="red" size="sm">
                          Sonlandırıldı
                        </Badge>
                      ) : (
                        <Badge color="gray" size="sm">
                          Süresi doldu
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {session.isActive ? (
                        <Tooltip label="Sonlandır">
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            onClick={() => setRevokeTarget(session)}
                          >
                            <IconX size={16} />
                          </ActionIcon>
                        </Tooltip>
                      ) : null}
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

      <ConfirmDialog
        opened={revokeTarget != null}
        title="Oturumu sonlandır"
        message={`${revokeTarget?.displayName ?? ""} kullanıcısının oturumu sonlandırılacak. Devam edilsin mi?`}
        confirmLabel="Sonlandır"
        loading={revokeBusy}
        onConfirm={() => void handleRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />

      <ConfirmDialog
        opened={revokeOthersOpen}
        title="Diğer oturumları sonlandır"
        message="Mevcut oturumunuz dışındaki tüm oturumlarınız sonlandırılacak. Devam edilsin mi?"
        confirmLabel="Sonlandır"
        loading={revokeBusy}
        onConfirm={() => void handleRevokeOthers()}
        onCancel={() => setRevokeOthersOpen(false)}
      />
    </Stack>
  );
}
