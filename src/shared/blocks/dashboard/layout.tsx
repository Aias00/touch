import { ReactNode } from 'react';

import { SidebarInset, SidebarProvider } from '@/shared/components/ui/sidebar';
import { Sidebar as SidebarType } from '@/shared/types/blocks/dashboard';

import { Sidebar } from './sidebar';

export function DashboardLayout({
  children,
  sidebar,
}: {
  children: ReactNode;
  sidebar: SidebarType;
}) {
  return (
    <SidebarProvider
      style={
        {
          '--sidebar-width': 'calc(var(--spacing) * 72)',
          '--header-height': 'calc(var(--spacing) * 14)',
        } as React.CSSProperties
      }
    >
      {sidebar && (
        <Sidebar variant={sidebar.variant || 'inset'} sidebar={sidebar} />
      )}
      <SidebarInset className="bg-[radial-gradient(circle_at_top_left,color-mix(in_oklch,var(--primary)_8%,transparent),transparent_32%),linear-gradient(180deg,color-mix(in_oklch,var(--muted)_58%,transparent)_0%,transparent_26%)]">
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
