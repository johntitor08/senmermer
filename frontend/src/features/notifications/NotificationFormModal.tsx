import { FormEvent, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Group,
  Modal,
  MultiSelect,
  Select,
  Stack,
  Textarea,
  TextInput,
} from "@mantine/core";
import { notifications as toast } from "@mantine/notifications";
import { IconAlertCircle } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { RoleDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";

export function NotificationFormModal({
  opened,
  roles,
  onClose,
  onSaved,
}: {
  opened: boolean;
  roles: RoleDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { hasPermission } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<string>("system");
  const [severity, setSeverity] = useState<string>("info");
  const [targetRoleCodes, setTargetRoleCodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (opened) {
      setTitle("");
      setBody("");
      setCategory("system");
      setSeverity("info");
      setTargetRoleCodes([]);
      setError(null);
    }
  }, [opened]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!hasPermission("notifications.create")) return;

    if (!title.trim() || !body.trim()) {
      setError("Başlık ve içerik zorunludur.");
      return;
    }
    if (targetRoleCodes.length === 0) {
      setError("En az bir hedef rol seçilmelidir.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await api.post("/notifications", {
        title: title.trim(),
        body: body.trim(),
        category,
        severity,
        targetRoleCodes,
      });
      toast.show({ color: "green", message: "Bildirim oluşturuldu." });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Bildirim oluşturulamadı.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title="Yeni Bildirim" centered>
      <form onSubmit={handleSubmit}>
        <Stack>
          {error ? (
            <Alert color="red" icon={<IconAlertCircle size={16} />}>
              {error}
            </Alert>
          ) : null}
          <TextInput
            label="Başlık"
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            required
          />
          <Textarea
            label="İçerik"
            value={body}
            onChange={(e) => setBody(e.currentTarget.value)}
            autosize
            minRows={3}
            required
          />
          <Group grow>
            <Select
              label="Kategori"
              data={[
                { value: "security", label: "Güvenlik" },
                { value: "authorization", label: "Yetkilendirme" },
                { value: "account", label: "Hesap" },
                { value: "system", label: "Sistem" },
              ]}
              value={category}
              onChange={(v) => setCategory(v ?? "system")}
            />
            <Select
              label="Önem"
              data={[
                { value: "info", label: "Bilgi" },
                { value: "warning", label: "Uyarı" },
                { value: "critical", label: "Kritik" },
              ]}
              value={severity}
              onChange={(v) => setSeverity(v ?? "info")}
            />
          </Group>
          <MultiSelect
            label="Hedef roller"
            searchable
            data={roles
              .filter((r) => r.isActive)
              .map((r) => ({ value: r.code, label: `${r.name} (${r.code})` }))}
            value={targetRoleCodes}
            onChange={setTargetRoleCodes}
            required
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose} disabled={submitting}>
              Vazgeç
            </Button>
            <Button type="submit" loading={submitting}>
              Gönder
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
