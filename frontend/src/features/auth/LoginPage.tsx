import { FormEvent, useState } from "react";
import {
  Alert,
  Button,
  Center,
  Container,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiRequestError } from "../../shared/api/client";
import { useAuth } from "../../shared/auth/AuthProvider";

export function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isLoading && isAuthenticated) {
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    return <Navigate to={from ?? "/"} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Kullanıcı adı ve parola zorunludur.");
      return;
    }
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError("Giriş sırasında beklenmeyen bir hata oluştu.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Center mih="100vh" bg="var(--mantine-color-gray-0)">
      <Container size={420} w="100%">
        <Title ta="center" order={2}>
          Sen Mermer Platform
        </Title>
        <Text c="dimmed" size="sm" ta="center" mt={5}>
          Şirket uygulamalarına merkezi giriş
        </Text>

        <Paper withBorder shadow="md" p="lg" mt="xl" radius="md">
          <form onSubmit={handleSubmit}>
            <Stack>
              {error ? (
                <Alert color="red" icon={<IconAlertCircle size={16} />}>
                  {error}
                </Alert>
              ) : null}
              <TextInput
                label="Kullanıcı adı"
                placeholder="kullanici.adi"
                value={username}
                onChange={(e) => setUsername(e.currentTarget.value)}
                autoComplete="username"
                required
              />
              <PasswordInput
                label="Parola"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                autoComplete="current-password"
                required
              />
              <Button type="submit" fullWidth loading={submitting}>
                Giriş yap
              </Button>
            </Stack>
          </form>
        </Paper>
      </Container>
    </Center>
  );
}
