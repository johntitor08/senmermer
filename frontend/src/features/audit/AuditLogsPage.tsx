import { useCallback, useEffect, useState } from "react";
import {
  Badge,
  Code,
  Group,
  Modal,
  Pagination,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconSearch } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { AuditLogDto } from "../../shared/api/api.types";
import { LoadingState } from "../../shared/ui/LoadingState";
import { EmptyState } from "../../shared/ui/EmptyState";

const PAGE_SIZE = 25;

const OUTCOME_COLORS: Record<string, string> = {
  success: "green",
  failure: "red",
  denied: "orange",
};

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<string | null>(null);
  const [entityTypeFilter, setEntityTypeFilter] = useState("");
  const [detail, setDetail] = useState<AuditLogDto | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (actionFilter.trim()) params.set("action", actionFilter.trim());
      if (outcomeFilter) params.set("outcome", outcomeFilter);
      if (entityTypeFilter.trim()) params.set("entityType", entityTypeFilter.trim());
      const result = await api.get<AuditLogDto[]>(`/audit-logs?${params.toString()}`);
      setLogs(result.data);
      setTotalPages(result.meta.pagination?.totalPages ?? 1);
    } catch (err) {
      notifications.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Audit logları yüklenemedi.",
      });
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, outcomeFilter, entityTypeFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const formatDetails = (json: string | null): string => {
    if (!json) return "-";
    try {
      return JSON.stringify(JSON.parse(json), null, 2);
    } catch {
      return json;
    }
  };

  return (
    <Stack>
      <Title order={2}>Audit Logları</Title>

      <Paper withBorder p="md" radius="md">
        <Group>
          <TextInput
            placeholder="Action ara"
            leftSection={<IconSearch size={16} />}
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.currentTarget.value);
              setPage(1);
            }}
            style={{ flex: 1, minWidth: 160 }}
          />
          <TextInput
            placeholder="Entity type (örn: user)"
            value={entityTypeFilter}
            onChange={(e) => {
              setEntityTypeFilter(e.currentTarget.value);
              setPage(1);
            }}
          />
          <Select
            placeholder="Sonuç"
            clearable
            data={[
              { value: "success", label: "Başarılı" },
              { value: "failure", label: "Başarısız" },
              { value: "denied", label: "Reddedildi" },
            ]}
            value={outcomeFilter}
            onChange={(v) => {
              setOutcomeFilter(v);
              setPage(1);
            }}
          />
        </Group>
      </Paper>

      {loading ? (
        <LoadingState />
      ) : logs.length === 0 ? (
        <EmptyState title="Audit kaydı bulunamadı" />
      ) : (
        <Paper withBorder radius="md">
          <Table.ScrollContainer minWidth={900}>
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Tarih</Table.Th>
                  <Table.Th>Aktör</Table.Th>
                  <Table.Th>Action</Table.Th>
                  <Table.Th>Entity</Table.Th>
                  <Table.Th>Sonuç</Table.Th>
                  <Table.Th>IP</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {logs.map((log) => (
                  <Table.Tr
                    key={log.auditLogId}
                    style={{ cursor: "pointer" }}
                    onClick={() => setDetail(log)}
                  >
                    <Table.Td>
                      <Text size="xs">
                        {new Date(log.createdAt).toLocaleString("tr-TR")}
                      </Text>
                    </Table.Td>
                    <Table.Td>{log.actorUsername ?? "-"}</Table.Td>
                    <Table.Td>
                      <Code>{log.action}</Code>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs">
                        {log.entityType}
                        {log.entityId ? ` · ${log.entityId.slice(0, 8)}…` : ""}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge color={OUTCOME_COLORS[log.outcome] ?? "gray"} size="sm">
                        {log.outcome}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{log.ipAddress ?? "-"}</Table.Td>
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

      <Modal
        opened={detail != null}
        onClose={() => setDetail(null)}
        title="Audit Kaydı Detayı"
        centered
        size="lg"
      >
        {detail ? (
          <Stack gap="xs">
            <Group>
              <Text size="sm" fw={600}>
                Action:
              </Text>
              <Code>{detail.action}</Code>
              <Badge color={OUTCOME_COLORS[detail.outcome] ?? "gray"} size="sm">
                {detail.outcome}
              </Badge>
            </Group>
            <Text size="sm">
              <b>Aktör:</b> {detail.actorUsername ?? "-"}
            </Text>
            <Text size="sm">
              <b>Entity:</b> {detail.entityType} {detail.entityId ?? ""}
            </Text>
            <Text size="sm">
              <b>Tarih:</b> {new Date(detail.createdAt).toLocaleString("tr-TR")}
            </Text>
            <Text size="sm">
              <b>IP:</b> {detail.ipAddress ?? "-"}
            </Text>
            <Text size="sm">
              <b>Correlation:</b> {detail.correlationId ?? "-"}
            </Text>
            <Text size="sm" fw={600}>
              Detaylar:
            </Text>
            <Code block>{formatDetails(detail.detailsJson)}</Code>
          </Stack>
        ) : null}
      </Modal>
    </Stack>
  );
}
