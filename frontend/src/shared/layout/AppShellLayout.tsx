import { AppShell, Box, Burger, Group, ScrollArea } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { Outlet } from "react-router-dom";
import { Header } from "./Header";
import { Navigation } from "./Navigation";
import { PlatformLogo } from "./PlatformLogo";
import {
  APP_HEADER_HEIGHT,
  APP_NAVBAR_BREAKPOINT,
  APP_NAVBAR_WIDTH,
} from "./responsiveLayout";

export function AppShellLayout() {
  const [opened, { toggle, close }] = useDisclosure(false);

  return (
    <AppShell
      layout="alt"
      header={{ height: APP_HEADER_HEIGHT }}
      navbar={{
        width: APP_NAVBAR_WIDTH,
        breakpoint: APP_NAVBAR_BREAKPOINT,
        collapsed: { mobile: !opened },
      }}
      padding="md"
    >
      <AppShell.Navbar p={0} className="app-shell-navbar">
        <Box className="app-sidebar-logo-zone" h={APP_HEADER_HEIGHT}>
          <PlatformLogo />
        </Box>
        <ScrollArea flex={1} type="auto" offsetScrollbars px="xs" pb="xs" className="app-shell-navbar-scroll">
          <Navigation onNavigate={close} />
        </ScrollArea>
      </AppShell.Navbar>
      <AppShell.Header>
        <Group h="100%" px="sm" wrap="nowrap" className="app-shell-header-inner">
          <Burger opened={opened} onClick={toggle} hiddenFrom="md" size="sm" />
          <Box className="app-header-main">
            <Header />
          </Box>
        </Group>
      </AppShell.Header>
      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
