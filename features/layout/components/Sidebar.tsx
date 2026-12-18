'use client';

import { Sidebar as DynamicSidebar } from '@/components/ui/shell/components/Sidebar';
import { CarolinaChat } from '@/features/meteor-chat/components/CarolinaChat';

interface SidebarProps {
  collapsed: boolean;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function Sidebar({ collapsed, mobileOpen, onMobileClose }: SidebarProps) {
  return (
    <>
      <DynamicSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onMobileClose={onMobileClose}
      />
      {/* Por ahora el chat de Carolina se monta con el menú: una vez por página. */}
      <CarolinaChat />
    </>
  );
}
