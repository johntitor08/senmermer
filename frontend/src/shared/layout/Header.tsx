import { useEffect, useState } from "react";
import {
  ActionIcon,
  Avatar,
  Badge,
  Box,
  Group,
  Indicator,
  Menu,
  Popover,
  ScrollArea,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { IconBell, IconChecks, IconLogout, IconUser } from "@tabler/icons-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { NotificationDto } from "../api/api.types";
import { useAuth } from "../auth/AuthProvider";

const NOTIFICATION_POLL_MS = 30000;

export function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);
  const [recent, setRecent] = useState<NotificationDto[]>([]);
  const [popoverOpened, setPopoverOpened] = useState(false);

  const loadNotifications = async () => {
    try {
      const result = await api.get<{ notifications: NotificationDto[]; unreadCount: number }>(
        "/notifications?page=1&pageSize=5"
      );
      setUnreadCount(result.data.unreadCount);
      setRecent(result.data.notifications);
    } catch {
      // bildirim yüklenemezse sayaç değişmez
    }
  };

  useEffect(() => {
    void loadNotifications();
    const interval = window.setInterval(() => void loadNotifications(), NOTIFICATION_POLL_MS);
    return () => window.clearInterval(interval);
  }, []);

  const markAllRead = async () => {
    try {
      await api.put("/notifications/read-all");
      await loadNotifications();
    } catch {
      // sessizce geç
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <Group justify="flex-end" h="100%" px="md" wrap="nowrap" className="app-header">
      <Group gap="xs" wrap="nowrap" className="app-header-actions">
        <Popover
          width="min(340px, calc(100vw - 24px))"
          position="bottom-end"
          shadow="md"
          opened={popoverOpened}
          onChange={setPopoverOpened}
        >
          <Popover.Target>
            <Indicator
              color="red"
              size={16}
              disabled={unreadCount === 0}
              label={unreadCount > 99 ? "99+" : unreadCount}
            >
              <ActionIcon
                variant="subtle"
                size="lg"
                aria-label="Bildirimler"
                onClick={() => setPopoverOpened((o) => !o)}
              >
                <IconBell size={20} />
              </ActionIcon>
            </Indicator>
          </Popover.Target>
          <Popover.Dropdown>
            <Group justify="space-between" mb="xs">
              <Text fw={600} size="sm">
                Bildirimler
              </Text>
              <ActionIcon variant="subtle" size="sm" onClick={markAllRead} title="Tümünü okundu işaretle">
                <IconChecks size={16} />
              </ActionIcon>
            </Group>
            <ScrollArea.Autosize mah={280}>
              {recent.length === 0 ? (
                <Text size="sm" c="dimmed">
                  Bildirim yok.
                </Text>
              ) : (
                <Stack gap="xs">
                  {recent.map((notification) => (
                    <div key={notification.id}>
                      <Group gap={6}>
                        {!notification.isRead ? <Badge size="xs" color="red" circle /> : null}
                        <Text size="sm" fw={notification.isRead ? 400 : 600}>
                          {notification.title}
                        </Text>
                      </Group>
                      <Text size="xs" c="dimmed" lineClamp={2}>
                        {notification.body}
                      </Text>
                    </div>
                  ))}
                </Stack>
              )}
            </ScrollArea.Autosize>
            <Text
              size="xs"
              c="blue"
              mt="xs"
              component={Link}
              to="/notifications"
              onClick={() => setPopoverOpened(false)}
            >
              Tüm bildirimleri gör
            </Text>
          </Popover.Dropdown>
        </Popover>

        <Menu position="bottom-end" shadow="md">
          <Menu.Target>
            <UnstyledButton>
              <Group gap="xs">
                <Avatar radius="xl" size="sm" color="blue">
                  {user?.displayName?.slice(0, 1).toUpperCase()}
                </Avatar>
                <Box className="app-header-user-copy">
                  <Text size="sm" fw={500}>
                    {user?.displayName}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {user?.department?.name ?? user?.username}
                  </Text>
                </Box>
              </Group>
            </UnstyledButton>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item leftSection={<IconUser size={16} />} component={Link} to="/sessions">
              Oturumlarım
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item leftSection={<IconLogout size={16} />} color="red" onClick={handleLogout}>
              Çıkış yap
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Group>
    </Group>
  );
}
