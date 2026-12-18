'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Topbar } from '@/features/layout/components/Topbar';
import { Sidebar } from '@/features/layout/components/Sidebar';
import { CartPanel } from '@/features/cart/components/CartPanel';
import { useCartPanel } from '@/features/cart/cart-panel-context';
import { CartStoreConflictModal } from '@/features/cart/components/CartStoreConflictModal';
import { cn } from '@/lib/utils/cn';
import { useSession } from '@/features/auth/session-context';
import { useNotifications } from '@/features/notifications/hooks/use-notifications';
import { useMediaQuery } from '@/features/layout/hooks/use-media-query';
import { LegalGate } from '@/features/legal/components/LegalGate';
import { ActiveOrderBubble } from '@/features/orders/components/buyer/ActiveOrderBubble';
import { isPublicPath } from '@/lib/auth/public-paths';
import { PlatformPauseWatcher } from '@/features/platform/components/PlatformPauseWatcher';
import { OnboardingProvider } from '@/features/onboarding/onboarding-context';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const session = useSession();
  const { fetchNotifications } = useNotifications();
  const cartPanel = useCartPanel();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Documentos legales por aceptar encima de la página: el recorrido guiado espera.
  const [legalBloquea, setLegalBloquea] = useState(true);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const isNoLayoutPage = isPublicPath(pathname);

  // Evita que el drawer móvil quede abierto tras navegar a otra ruta.
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // Si la sesión se cae mientras ya estamos en una página protegida (token
  // vencido, logout desde otra pestaña), saca al usuario en vez de dejarlo
  // viendo una página "muerta" hasta la próxima navegación.
  useEffect(() => {
    if (session.hydrated && !session.isLoggedIn && !isNoLayoutPage) {
      router.replace('/');
    }
  }, [session.hydrated, session.isLoggedIn, isNoLayoutPage, router]);

  useEffect(() => {
    if (session.hydrated && ['admin', 'provider', 'runner', 'logistics', 'accountant'].includes(session.role)) {
      fetchNotifications();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.hydrated, session.role]);

  if (isNoLayoutPage) return <>{children}</>;

  return (
    <OnboardingProvider bloqueado={legalBloquea}>
    <div className="min-h-screen bg-[#F7F5EE]">
      <Topbar
        onCartOpen={cartPanel.open}
        onToggleSidebar={() =>
          isDesktop ? setSidebarCollapsed(v => !v) : setMobileNavOpen(v => !v)
        }
      />
      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileNavOpen}
        onMobileClose={() => setMobileNavOpen(false)}
      />
      <main
        className={cn(
          "pt-16 min-h-screen pl-0 transition-all duration-300",
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        )}
      >
        {/* Plataforma en pausa: saca a quien tenía la app abierta, y al
            superadmin le recuerda que solo él la ve. */}
        <PlatformPauseWatcher enabled={session.hydrated && session.isLoggedIn} />
        {children}
      </main>
      <CartPanel isOpen={cartPanel.isOpen} onClose={cartPanel.close} />
      <CartStoreConflictModal />

      {/* El pedido en curso del comprador, a la vista mientras navega. Solo
          aparece para compradores con un pedido en curso. */}
      <ActiveOrderBubble />

      {/* Si se publicó una versión nueva de los términos o de la política de
          datos, no se sigue hasta aceptarla. Se monta acá porque este shell ya
          envuelve todo lo que exige sesión, y ya espera a que el estado esté
          hidratado. */}
      <LegalGate enabled={session.hydrated && session.isLoggedIn} onBloqueaChange={setLegalBloquea} />
    </div>
    </OnboardingProvider>
  );
}
