import { FormEvent, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Group,
  Modal,
  Select,
  Stack,
  Switch,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle } from "@tabler/icons-react";
import { api, ApiRequestError } from "../../shared/api/client";
import { DepartmentDto } from "../../shared/api/api.types";
import { useAuth } from "../../shared/auth/AuthProvider";

export function DepartmentFormModal({
  opened,
  department,
  departments,
  onClose,
  onSaved,
}: {
  opened: boolean;
  department: DepartmentDto | null;
  departments: DepartmentDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { hasPermission } = useAuth();
  const isEdit = department != null;

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [parentId, setParentId] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (opened) {
      setName(department?.name ?? "");
      setCode(department?.code ?? "");
      setParentId(department?.parentDepartmentId ?? null);
      setIsActive(department?.isActive ?? true);
      setError(null);
    }
  }, [opened, department]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isEdit && !hasPermission("departments.update")) return;
    if (!isEdit && !hasPermission("departments.create")) return;

    if (!name.trim() || !code.trim()) {
      setError("Ad ve kod zorunludur.");
      return;
    }
    if (isEdit && parentId === department?.id) {
      setError("Bir departman kendisinin üst departmanı olamaz.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (isEdit && department) {
        await api.put(`/departments/${department.id}`, {
          name: name.trim(),
          code: code.trim(),
          parentDepartmentId: parentId,
          isActive,
        });
        notifications.show({ color: "green", message: "Departman güncellendi." });
      } else {
        await api.post("/departments", {
          name: name.trim(),
          code: code.trim(),
          parentDepartmentId: parentId,
        });
        notifications.show({ color: "green", message: "Departman oluşturuldu." });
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
    name.trim() !== (department?.name ?? "") ||
    code.trim() !== (department?.code ?? "") ||
    parentId !== (department?.parentDepartmentId ?? null) ||
    isActive !== (department?.isActive ?? true);

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEdit ? "Departman Düzenle" : "Yeni Departman"}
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
            label="Departman adı"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            required
          />
          <TextInput
            label="Kod"
            description="Benzersiz teknik kod (örn: BT)"
            value={code}
            onChange={(e) => setCode(e.currentTarget.value)}
            required
          />
          <Select
            label="Üst departman"
            clearable
            searchable
            data={departments
              .filter((d) => d.id !== department?.id && d.isActive)
              .map((d) => ({ value: d.id, label: d.name }))}
            value={parentId}
            onChange={setParentId}
          />
          {isEdit ? (
            <Switch
              label="Aktif"
              checked={isActive}
              onChange={(e) => setIsActive(e.currentTarget.checked)}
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
