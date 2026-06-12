import { NavLink as MantineNavLink } from "@mantine/core";
import {
  IconApps,
  IconBell,
  IconBuilding,
  IconClipboardList,
  IconDeviceDesktop,
  IconLayoutDashboard,
  IconShieldLock,
  IconUsers,
} from "@tabler/icons-react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  permission?: string;
  anyOf?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { label: "Kontrol Paneli", to: "/", icon: <IconLayoutDashboard size={18} /> },
  { label: "Kullanıcılar", to: "/users", icon: <IconUsers size={18} />, permission: "users.read" },
  { label: "Departmanlar", to: "/departments", icon: <IconBuilding size={18} />, permission: "departments.read" },
  { label: "Roller", to: "/roles", icon: <IconShieldLock size={18} />, permission: "roles.read" },
  { label: "Uygulama Yönetimi", to: "/applications", icon: <IconApps size={18} />, permission: "applications.read" },
  { label: "Bildirimler", to: "/notifications", icon: <IconBell size={18} /> },
  { label: "Oturumlar", to: "/sessions", icon: <IconDeviceDesktop size={18} />, anyOf: ["sessions.read"] },
  { label: "Denetim Kayıtları", to: "/audit-logs", icon: <IconClipboardList size={18} />, permission: "audit.read" },
];

export function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { hasPermission, hasAnyPermission } = useAuth();
  const location = useLocation();

  return (
    <>
      {NAV_ITEMS.filter((item) => {
        if (item.permission) return hasPermission(item.permission);
        if (item.anyOf) return hasAnyPermission(item.anyOf);
        return true;
      }).map((item) => (
        <MantineNavLink
          key={item.to}
          component={NavLink}
          to={item.to}
          label={item.label}
          leftSection={item.icon}
          className="app-nav-link"
          active={location.pathname === item.to}
          onClick={onNavigate}
        />
      ))}
    </>
  );
}
