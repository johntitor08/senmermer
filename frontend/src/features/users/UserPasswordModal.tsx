import { FormEvent, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Group,
  Modal,
  PasswordInput,
  Stack,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { UserDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";

export function UserPasswordModal({
  user,
  onClose,
  onSaved,
}: {
  user: UserDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { hasPermission } = useAuth();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeSessions, setRevokeSessions] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setNewPassword("");
      setConfirmPassword("");
      setRevokeSessions(true);
      setError(null);
    }
  }, [user]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    if (!hasPermission("users.password.update")) return;

    if (newPassword.length < 8) {
      setError("Parola en az 8 karakter olmalıdır.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Parolalar eşleşmiyor.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await api.put(`/users/${user.id}/password`, { newPassword, revokeSessions });
      notifications.show({ color: "green", message: "Parola güncellendi." });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Parola güncellenemedi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      opened={user != null}
      onClose={onClose}
      title={`Parola Değiştir: ${user?.displayName ?? ""}`}
      centered
    >
      <form onSubmit={handleSubmit}>
        <Stack>
          {error ? (
            <Alert color="red" icon={<IconAlertCircle size={16} />}>
              {error}
            </Alert>
          ) : null}
          <PasswordInput
            label="Yeni parola"
            description="En az 8 karakter"
            value={newPassword}
            onChange={(e) => setNewPassword(e.currentTarget.value)}
            required
          />
          <PasswordInput
            label="Yeni parola (tekrar)"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.currentTarget.value)}
            required
          />
          <Checkbox
            label="Kullanıcının mevcut oturumlarını sonlandır"
            checked={revokeSessions}
            onChange={(e) => setRevokeSessions(e.currentTarget.checked)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose} disabled={submitting}>
              Vazgeç
            </Button>
            <Button type="submit" loading={submitting}>
              Güncelle
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
