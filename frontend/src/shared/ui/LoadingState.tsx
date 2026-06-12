import { Center, Loader, Stack, Text } from "@mantine/core";

export function LoadingState({ label = "Yükleniyor..." }: { label?: string }) {
  return (
    <Center mih={200}>
      <Stack align="center" gap="xs">
        <Loader size="md" />
        <Text size="sm" c="dimmed">
          {label}
        </Text>
      </Stack>
    </Center>
  );
}
