import { Center, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconInbox } from "@tabler/icons-react";

export function EmptyState({
  title = "Kayıt bulunamadı",
  description,
}: {
  title?: string;
  description?: string;
}) {
  return (
    <Center mih={160}>
      <Stack align="center" gap="xs">
        <ThemeIcon variant="light" size="xl" radius="xl" color="gray">
          <IconInbox size={24} />
        </ThemeIcon>
        <Text fw={500}>{title}</Text>
        {description ? (
          <Text size="sm" c="dimmed">
            {description}
          </Text>
        ) : null}
      </Stack>
    </Center>
  );
}
