import { FormEvent, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Group,
  Modal,
  MultiSelect,
  PasswordInput,
  Select,
  Stack,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { DepartmentDto, RoleDto, UserDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";

const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,60}$/;

function sameStringSet(a: string[], b: string[]): boolean {
  return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
}

export function UserFormModal({
  opened,
  user,
  departments,
  roles,
  onClose,
  onSaved,
}: {
  opened: boolean;
  user: UserDto | null;
  departments: DepartmentDto[];
  roles: RoleDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { hasPermission } = useAuth();
  const isEdit = user != null;

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [roleCodes, setRoleCodes] = useState<string[]>([]);
  const [initialPassword, setInitialPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (opened) {
      setUsername(user?.username ?? "");
      setDisplayName(user?.displayName ?? "");
      setEmail(user?.email ?? "");
      setDepartmentId(user?.departmentId ?? null);
      setRoleCodes(user?.roles ?? []);
      setInitialPassword("");
      setError(null);
    }
  }, [opened, user]);

  const validate = (): string | null => {
    if (!USERNAME_REGEX.test(username)) {
      return "Kullanıcı adı 3-60 karakter olmalı ve yalnız harf, rakam, nokta, alt çizgi, tire içermelidir.";
    }
    if (!displayName.trim()) return "Ad soyad zorunludur.";
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "Geçersiz e-posta adresi.";
    if (!isEdit && initialPassword.length < 8) return "Parola en az 8 karakter olmalıdır.";
    return null;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    // Submit handler içinde permission kontrolü
    if (isEdit && !hasPermission("users.update")) return;
    if (!isEdit && !hasPermission("users.create")) return;

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (isEdit && user) {
        await api.put(`/users/${user.id}`, {
          username: user.username === "admin" ? undefined : username,
          displayName,
          email: email || null,
          departmentId,
        });
        if (
          hasPermission("users.roles.assign") &&
          JSON.stringify([...roleCodes].sort()) !== JSON.stringify([...user.roles].sort())
        ) {
          await api.put(`/users/${user.id}/roles`, { roleCodes });
        }
        notifications.show({ color: "green", message: "Kullanıcı güncellendi." });
      } else {
        await api.post("/users", {
          username,
          displayName,
          email: email || null,
          departmentId,
          roleCodes,
          status: "active",
          initialPassword,
        });
        notifications.show({ color: "green", message: "Kullanıcı oluşturuldu." });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Kayıt sırasında hata oluştu.");
    } finally {
      setSubmitting(false);
    }
  };

  const hasChanges =
    !isEdit ||
    (user != null &&
      username !== user.username &&
      user.username !== "admin") ||
    displayName.trim() !== (user?.displayName ?? "") ||
    (email.trim() || null) !== (user?.email ?? null) ||
    departmentId !== (user?.departmentId ?? null) ||
    !sameStringSet(roleCodes, user?.roles ?? []);

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEdit ? "Kullanıcı Düzenle" : "Yeni Kullanıcı"}
      centered
    >
      <form onSubmit={handleSubmit}>
        <Stack>
          {error ? (
            <Alert color="red" icon={<IconAlertCircle size={16} />}>
              {error}
            </Alert>
          ) : null}
          <TextInput
            label="Kullanıcı adı"
            value={username}
            onChange={(e) => setUsername(e.currentTarget.value)}
            disabled={isEdit && user?.username === "admin"}
            description={
              isEdit && user?.username === "admin"
                ? "Admin kullanıcısının kullanıcı adı değiştirilemez."
                : undefined
            }
            required
          />
          <TextInput
            label="Ad Soyad"
            value={displayName}
            onChange={(e) => setDisplayName(e.currentTarget.value)}
            required
          />
          <TextInput
            label="E-posta"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
          />
          <Select
            label="Departman"
            clearable
            searchable
            data={departments
              .filter((d) => d.isActive)
              .map((d) => ({ value: d.id, label: d.name }))}
            value={departmentId}
            onChange={setDepartmentId}
          />
          {hasPermission("users.roles.assign") ? (
            <MultiSelect
              label="Roller"
              searchable
              data={roles
                .filter((r) => r.isActive)
                .map((r) => ({ value: r.code, label: `${r.name} (${r.code})` }))}
              value={roleCodes}
              onChange={setRoleCodes}
            />
          ) : null}
          {!isEdit ? (
            <PasswordInput
              label="Başlangıç parolası"
              description="En az 8 karakter"
              value={initialPassword}
              onChange={(e) => setInitialPassword(e.currentTarget.value)}
              required
            />
          ) : null}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose} disabled={submitting}>
              Vazgeç
            </Button>
            <Button type="submit" loading={submitting} disabled={isEdit && !hasChanges}>
              {isEdit ? "Güncelle" : "Oluştur"}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
