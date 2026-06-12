import { FormEvent, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Group,
  Modal,
  Stack,
  Switch,
  Textarea,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { ApplicationAdminDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";

const APP_KEY_REGEX = /^[a-z][a-z0-9_]{1,99}$/;

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function ApplicationFormModal({
  opened,
  application,
  onClose,
  onSaved,
}: {
  opened: boolean;
  application: ApplicationAdminDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { hasPermission } = useAuth();
  const isEdit = application != null;

  const [appKey, setAppKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [launchUrl, setLaunchUrl] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (opened) {
      setAppKey(application?.appKey ?? "");
      setName(application?.name ?? "");
      setDescription(application?.description ?? "");
      setIconUrl(application?.iconUrl ?? "");
      setLaunchUrl(application?.launchUrl ?? "");
      setIsActive(application?.isActive ?? true);
      setError(null);
    }
  }, [opened, application]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isEdit && !hasPermission("applications.update")) return;
    if (!isEdit && !hasPermission("applications.create")) return;

    if (!isEdit && !APP_KEY_REGEX.test(appKey)) {
      setError("Uygulama anahtarı küçük harfle başlamalı; küçük harf, rakam ve alt çizgi içermelidir.");
      return;
    }
    if (!name.trim()) {
      setError("Uygulama adı zorunludur.");
      return;
    }
    if (!isValidUrl(launchUrl)) {
      setError("Açılış URL'si geçerli bir http/https adresi olmalıdır.");
      return;
    }
    if (iconUrl && !isValidUrl(iconUrl)) {
      setError("İkon URL geçerli bir http/https adresi olmalıdır.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (isEdit && application) {
        await api.put(`/applications/${application.id}`, {
          name: name.trim(),
          description: description.trim() || null,
          iconUrl: iconUrl.trim() || null,
          launchUrl: launchUrl.trim(),
          status: isActive ? "active" : "inactive",
        });
        notifications.show({ color: "green", message: "Uygulama güncellendi." });
      } else {
        await api.post("/applications", {
          appKey,
          name: name.trim(),
          description: description.trim() || null,
          iconUrl: iconUrl.trim() || null,
          launchUrl: launchUrl.trim(),
          status: isActive ? "active" : "inactive",
        });
        notifications.show({ color: "green", message: "Uygulama oluşturuldu." });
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
    name.trim() !== (application?.name ?? "") ||
    (description.trim() || null) !== (application?.description ?? null) ||
    (iconUrl.trim() || null) !== (application?.iconUrl ?? null) ||
    launchUrl.trim() !== (application?.launchUrl ?? "") ||
    isActive !== (application?.isActive ?? true);

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEdit ? "Uygulama Düzenle" : "Yeni Uygulama"}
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
            label="Uygulama anahtarı"
            description="Entegrasyonlarda kullanılan sabit teknik anahtar (örn: filo_yonetimi)"
            value={appKey}
            onChange={(e) => setAppKey(e.currentTarget.value)}
            disabled={isEdit}
            required
          />
          <TextInput
            label="Uygulama adı"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            required
          />
          <Textarea
            label="Açıklama"
            value={description}
            onChange={(e) => setDescription(e.currentTarget.value)}
            autosize
            minRows={2}
          />
          <TextInput
            label="İkon URL"
            value={iconUrl}
            onChange={(e) => setIconUrl(e.currentTarget.value)}
          />
          <TextInput
            label="Açılış URL'si"
            value={launchUrl}
            onChange={(e) => setLaunchUrl(e.currentTarget.value)}
            required
          />
          <Switch
            label="Aktif"
            checked={isActive}
            onChange={(e) => setIsActive(e.currentTarget.checked)}
          />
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
