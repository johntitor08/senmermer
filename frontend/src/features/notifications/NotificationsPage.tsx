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
  Text,
  Title,
  Tooltip,
} from "@mantine/core";
import { notifications as toast } from "@mantine/notifications";
import { IconCheck, IconChecks, IconPlus, IconTrash } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { NotificationDto, RoleDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";
import { LoadingState } from "../../shared/ui/LoadingState";
import { EmptyState } from "../../shared/ui/EmptyState";
import { PermissionGuard } from "../../shared/ui/PermissionGuard";
import { formatDateTime } from "../../shared/utils/date";
import { NotificationFormModal } from "./NotificationFormModal";

const PAGE_SIZE = 20;

const SEVERITY_COLORS: Record<string, string> = {
  info: "blue",
  warning: "orange",
  critical: "red",
};

export function NotificationsPage() {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [formOpened, setFormOpened] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
        unreadOnly: String(unreadOnly),
      });
      const result = await api.get<{ notifications: NotificationDto[]; unreadCount: number }>(
        `/notifications?${params.toString()}`
      );
      setItems(result.data.notifications);
      setTotalPages(result.meta.pagination?.totalPages ?? 1);
    } catch (err) {
      toast.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Bildirimler yüklenemedi.",
      });
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  const loadRoles = useCallback(async () => {
    if (!hasPermission("roles.read")) return;
    try {
      const result = await api.get<RoleDto[]>("/roles?page=1&pageSize=100");
      setRoles(result.data);
    } catch {
      // sessizce geç
    }
  }, [hasPermission]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const toggleRead = async (notification: NotificationDto) => {
    try {
      await api.put(`/notifications/${notification.id}/read-toggle`);
      await loadNotifications();
    } catch (err) {
      toast.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "İşlem başarısız.",
      });
    }
  };

  const markAllRead = async () => {
    try {
      await api.put("/notifications/read-all");
      await loadNotifications();
    } catch (err) {
      toast.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "İşlem başarısız.",
      });
    }
  };

  const remove = async (notification: NotificationDto) => {
    if (!hasPermission("notifications.manage")) return;
    try {
      await api.delete(`/notifications/${notification.id}`);
      toast.show({ color: "green", message: "Bildirim silindi." });
      await loadNotifications();
    } catch (err) {
      toast.show({
        color: "red",
        message: err instanceof ApiRequestError ? err.message : "Bildirim silinemedi.",
      });
    }
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Bildirimler</Title>
        <Group>
          <Button
            variant="light"
            leftSection={<IconChecks size={16} />}
            onClick={() => void markAllRead()}
          >
            Tümünü okundu işaretle
          </Button>
          <PermissionGuard permission="notifications.create">
            <Button leftSection={<IconPlus size={16} />} onClick={() => setFormOpened(true)}>
              Bildirim Oluştur
            </Button>
          </PermissionGuard>
        </Group>
      </Group>

      <Paper withBorder p="md" radius="md">
        <Switch
          label="Yalnız okunmamışlar"
          checked={unreadOnly}
          onChange={(e) => {
            setUnreadOnly(e.currentTarget.checked);
            setPage(1);
          }}
        />
      </Paper>

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="Bildirim yok" />
      ) : (
        <Stack gap="xs">
          {items.map((notification) => (
            <Paper key={notification.id} withBorder p="md" radius="md">
              <Group justify="space-between" wrap="nowrap" align="flex-start">
                <div style={{ flex: 1 }}>
                  <Group gap={8}>
                    <Text fw={notification.isRead ? 400 : 700}>{notification.title}</Text>
                    <Badge size="xs" color={SEVERITY_COLORS[notification.severity] ?? "gray"}>
                      {notification.severity}
                    </Badge>
                    <Badge size="xs" variant="outline">
                      {notification.category}
                    </Badge>
                  </Group>
                  <Text size="sm" c="dimmed" mt={4}>
                    {notification.body}
                  </Text>
                  <Text size="xs" c="dimmed" mt={4}>
                    {formatDateTime(notification.createdAt)}
                  </Text>
                </div>
                <Group gap={4} wrap="nowrap">
                  <Tooltip
                    label={notification.isRead ? "Okunmadı işaretle" : "Okundu işaretle"}
                  >
                    <ActionIcon
                      variant="subtle"
                      color={notification.isRead ? "gray" : "green"}
                      onClick={() => void toggleRead(notification)}
                    >
                      <IconCheck size={16} />
                    </ActionIcon>
                  </Tooltip>
                  <PermissionGuard permission="notifications.manage">
                    <Tooltip label="Sil">
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        onClick={() => void remove(notification)}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Tooltip>
                  </PermissionGuard>
                </Group>
              </Group>
            </Paper>
          ))}
        </Stack>
      )}

      {totalPages > 1 ? (
        <Group justify="center">
          <Pagination value={page} onChange={setPage} total={totalPages} />
        </Group>
      ) : null}

      <NotificationFormModal
        opened={formOpened}
        roles={roles}
        onClose={() => setFormOpened(false)}
        onSaved={() => {
          setFormOpened(false);
          void loadNotifications();
        }}
      />
    </Stack>
  );
}
