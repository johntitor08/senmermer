import { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Grid,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { IconAlertCircle, IconExternalLink } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import {
  ApplicationAdminDto,
  ApplicationDashboardDto,
  DashboardMetricsDto,
} from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";
import { LoadingState } from "../../shared/ui/LoadingState";
import { EmptyState } from "../../shared/ui/EmptyState";
import { PermissionGuard } from "../../shared/ui/PermissionGuard";
import { DataTableScroll } from "../../shared/ui/DataTableScroll";
import { formatDateTime } from "../../shared/utils/date";

type ListResponse =
  | { mode: "user"; applications: ApplicationDashboardDto[] }
  | { mode: "admin"; applications: ApplicationAdminDto[] };

export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const [apps, setApps] = useState<ApplicationDashboardDto[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetricsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const result = await api.get<ListResponse>("/applications");
      if (result.data.mode === "user") {
        setApps(result.data.applications);
      } else {
        // Yönetici görünümünde de dashboard kartları kullanıcının kendi erişimine göre değil,
        // aktif uygulamalar üzerinden gösterilir.
        setApps(
          result.data.applications
            .filter((a) => a.isActive)
            .map((a) => ({
              id: a.id,
              appKey: a.appKey,
              name: a.name,
              description: a.description,
              iconUrl: a.iconUrl,
              launchUrl: a.launchUrl,
              scopes: [],
            }))
        );
      }
      setError(null);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Uygulamalar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  };

  const loadMetrics = async () => {
    if (!hasPermission("users.read")) return;
    try {
      const result = await api.get<DashboardMetricsDto>("/dashboard/metrics");
      setMetrics(result.data);
    } catch {
      // metrik yüklenemezse kartlar gizli kalır
    }
  };

  useEffect(() => {
    void loadData();
    void loadMetrics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openApplication = async (app: ApplicationDashboardDto) => {
    try {
      const result = await api.post<{ launchUrl: string }>(`/applications/${app.id}/launch`);
      window.open(result.data.launchUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(
        err instanceof ApiRequestError ? err.message : "Uygulama açılırken hata oluştu."
      );
    }
  };

  if (loading) return <LoadingState />;

  return (
    <Stack>
      <div>
        <Title order={2}>Hoş geldiniz, {user?.displayName}</Title>
        <Text c="dimmed" size="sm">
          Erişiminiz olan şirket uygulamaları aşağıda listelenir.
        </Text>
      </div>

      {error ? (
        <Alert color="red" icon={<IconAlertCircle size={16} />}>
          {error}
        </Alert>
      ) : null}

      <PermissionGuard permission="users.read">
        {metrics ? (
          <SimpleGrid cols={{ base: 2, sm: 3, lg: 5 }}>
            <MetricCard label="Aktif kullanıcı" value={metrics.activeUsers} />
            <MetricCard label="Aktif uygulama" value={metrics.activeApplications} />
            <MetricCard label="Aktif oturum" value={metrics.activeSessions} />
            <MetricCard label="Kilitli kullanıcı" value={metrics.lockedUsers} color="orange" />
            <MetricCard
              label="Kritik bildirim"
              value={metrics.criticalNotifications}
              color="red"
            />
          </SimpleGrid>
        ) : null}
      </PermissionGuard>

      {apps.length === 0 ? (
        <EmptyState
          title="Erişebileceğiniz uygulama yok"
          description="Uygulama erişimi için sistem yöneticinizle iletişime geçin."
        />
      ) : (
        <Grid>
          {apps.map((app) => (
            <Grid.Col key={app.id} span={{ base: 12, sm: 6, lg: 4 }}>
              <Card withBorder radius="md" h="100%">
                <Group wrap="nowrap" align="flex-start">
                  <Avatar src={app.iconUrl} radius="md" size="lg" color="blue">
                    {app.name.slice(0, 1).toUpperCase()}
                  </Avatar>
                  <div style={{ flex: 1 }}>
                    <Text fw={600}>{app.name}</Text>
                    <Text size="sm" c="dimmed" lineClamp={2}>
                      {app.description ?? "Açıklama yok."}
                    </Text>
                    {app.scopes.length > 0 ? (
                      <Group gap={4} mt={6}>
                        {app.scopes.map((scope) => (
                          <Badge key={scope} size="xs" variant="light">
                            {scope}
                          </Badge>
                        ))}
                      </Group>
                    ) : null}
                  </div>
                </Group>
                <Button
                  mt="md"
                  fullWidth
                  variant="light"
                  rightSection={<IconExternalLink size={16} />}
                  onClick={() => void openApplication(app)}
                >
                  Uygulamayı Aç
                </Button>
              </Card>
            </Grid.Col>
          ))}
        </Grid>
      )}

      <PermissionGuard permission="users.read">
        {metrics && metrics.recentLogins.length > 0 ? (
          <Paper withBorder p="md" radius="md">
            <Title order={5} mb="sm">
              Son giriş aktiviteleri
            </Title>
            <DataTableScroll minWidth={720}>
              <Table striped highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Kullanıcı</Table.Th>
                    <Table.Th>Sonuç</Table.Th>
                    <Table.Th>IP</Table.Th>
                    <Table.Th>Tarih</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {metrics.recentLogins.map((login, index) => (
                    <Table.Tr key={index}>
                      <Table.Td>{login.username}</Table.Td>
                      <Table.Td>
                        <Badge color={login.outcome === "success" ? "green" : "red"} size="sm">
                          {login.outcome === "success" ? "Başarılı" : "Başarısız"}
                        </Badge>
                      </Table.Td>
                      <Table.Td>{login.ipAddress ?? "-"}</Table.Td>
                      <Table.Td>{formatDateTime(login.createdAt)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </DataTableScroll>
          </Paper>
        ) : null}
      </PermissionGuard>
    </Stack>
  );
}

function MetricCard({
  label,
  value,
  color = "blue",
}: {
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <Paper withBorder p="md" radius="md">
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
        {label}
      </Text>
      <Text size="xl" fw={700} c={color}>
        {value}
      </Text>
    </Paper>
  );
}
