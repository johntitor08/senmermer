import { Box, Text } from "@mantine/core";
import { Link } from "react-router-dom";

function LogoMark() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="platform-logo-mark"
    >
      <rect width="32" height="32" rx="8" fill="var(--mantine-color-blue-6)" />
      <path
        d="M6 22 L11 10 L16 18 L21 8 L26 22 Z"
        fill="var(--mantine-color-blue-1)"
        opacity="0.9"
      />
      <path
        d="M6 22 L16 18 L26 22"
        stroke="var(--mantine-color-blue-3)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlatformLogo() {
  return (
    <Box
      component={Link}
      to="/"
      className="platform-logo"
      aria-label="Sen Mermer Platform — Kontrol Paneli"
    >
      <LogoMark />
      <Box className="platform-logo-copy">
        <Text size="sm" fw={600} lh={1.2} className="platform-logo-title">
          Sen Mermer
        </Text>
        <Text size="xs" c="dimmed" lh={1.2} className="platform-logo-subtitle">
          Platform
        </Text>
      </Box>
    </Box>
  );
}
