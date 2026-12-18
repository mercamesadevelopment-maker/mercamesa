'use client';

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShoppingCart,
  User,
  LogOut,
  LayoutDashboard,
  MessageSquare,
  ChevronDown,
  Bell,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { cn } from '@/lib/utils/cn';
import { useTopbar } from '../hooks/useTopbar';
import { HelpTourButton } from '@/features/onboarding/components/HelpTourButton';
import { useOnboarding } from '@/features/onboarding/onboarding-context';
import { useMediaQuery } from '@/features/layout/hooks/use-media-query';

interface TopbarProps {
  onCartOpen: () => void;
  onToggleSidebar: () => void;
}

export function Topbar({ onCartOpen, onToggleSidebar }: TopbarProps) {
  const {
    session,
    router,
    showProfileMenu,
    toggleProfileMenu,
    closeProfileMenu,
    cartCount,
    unreadNotifs,
    handleLogout,
  } = useTopbar();
  const onboarding = useOnboarding();
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  // El equipo de la plaza tampoco compra: no ve la canasta.
  const isStaff = ['admin', 'provider', 'runner', 'logistics', 'accountant'].includes(session.role);

  return (
    <header className="fixed top-0 left-0 w-full h-16 bg-mm-g text-white z-[60] flex items-center justify-between px-4 lg:px-8 shadow-lg">
      <div className="flex items-center gap-3">
        <button
          // En celular el menú está cerrado: el recorrido señala el botón que lo abre.
          data-tour={isDesktop ? undefined : 'menu'}
          aria-label="Menú"
          onClick={onToggleSidebar}
          className="p-2 hover:bg-white/10 rounded-xl transition-colors shrink-0"
        >
          <LayoutDashboard className="w-6 h-6" />
        </button>

        {/* En celular solo el símbolo: la barra no tiene espacio para la palabra. */}
        <BrandLogo tono="oscuro" className="text-xl hidden sm:inline-flex" />
        <BrandLogo tono="oscuro" soloSimbolo className="text-xl sm:hidden" />
      </div>

      <div className="flex-grow max-w-xl mx-8 hidden lg:block text-mm-gll font-medium text-sm tracking-wide">
        {session.role === 'admin'
          ? 'PANEL DE ADMINISTRACIÓN'
          : session.role === 'provider'
          ? 'GESTIÓN DE PROVEEDOR'
          : session.role === 'runner'
          ? 'PEDIDOS POR RECOGER'
          : session.role === 'logistics'
          ? 'LOGÍSTICA DE LA PLAZA'
          : session.role === 'accountant'
          ? 'CONTABILIDAD'
          : 'MARKETPLACE MERCAMESA'}
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <HelpTourButton />

        {!isStaff && (
          <button
            data-tour="canasta"
            onClick={onCartOpen}
            className="relative p-2 hover:bg-white/10 rounded-full transition-colors"
          >
            <ShoppingCart className="w-6 h-6" />

            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-mm-oro text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-mm-g animate-pop-in">
                {cartCount}
              </span>
            )}
          </button>
        )}

        {isStaff && (
          <button
            data-tour="campana"
            onClick={() => router.push('/notifications')}
            className="relative p-2 hover:bg-white/10 rounded-full transition-colors"
          >
            <Bell className="w-6 h-6" />

            {unreadNotifs > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-mm-oro text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-mm-g animate-pop-in">
                {unreadNotifs}
              </span>
            )}
          </button>
        )}

        <div className="relative">
          <button
            data-tour="perfil"
            onClick={toggleProfileMenu}
            className="flex items-center gap-2 pl-2 border-l border-white/20 ml-2 hover:bg-white/10 p-1 rounded-xl transition-all"
          >
            {session.profile.avatar ? (
              <div className="w-8 h-8 rounded-full overflow-hidden border border-white/20">
                <img
                  src={session.profile.avatar}
                  alt="Profile"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            ) : (
              <User className="w-5 h-5 text-white" />
            )}

            <div className="text-left hidden sm:block">
              <p className="text-xs font-bold leading-none">
                {session.profile.name}
              </p>

              <p className="text-[10px] text-mm-gll uppercase font-bold tracking-tighter">
                {session.role}
              </p>
            </div>

            <ChevronDown
              className={cn(
                'w-4 h-4 text-mm-gll transition-transform',
                showProfileMenu && 'rotate-180'
              )}
            />
          </button>

          <AnimatePresence>
            {showProfileMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={closeProfileMenu}
                />

                <motion.div
                  initial={{
                    opacity: 0,
                    y: 10,
                    scale: 0.95,
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                  }}
                  exit={{
                    opacity: 0,
                    y: 10,
                    scale: 0.95,
                  }}
                  className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-mm-crd z-50 overflow-hidden py-2"
                >
                  <div className="px-4 py-3 border-b border-mm-crd mb-2">
                    <p className="text-xs text-mm-txw font-bold uppercase tracking-widest leading-none mb-1">
                      Tu Cuenta
                    </p>

                    <p className="text-sm font-bold text-mm-g truncate">
                      {session.profile.name}
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      router.push('/profile');
                      closeProfileMenu();
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-mm-txs hover:bg-mm-gbg hover:text-mm-g flex items-center gap-2 transition-colors"
                  >
                    <User className="w-4 h-4" />
                    Mi Perfil
                  </button>

                  <button
                    onClick={() => {
                      router.push('/support');
                      closeProfileMenu();
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-mm-txs hover:bg-mm-gbg hover:text-mm-g flex items-center gap-2 transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Ayuda y Soporte
                  </button>

                  {onboarding.disponible && (
                    <button
                      onClick={() => {
                        closeProfileMenu();
                        onboarding.verBienvenida();
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-mm-txs hover:bg-mm-gbg hover:text-mm-g flex items-center gap-2 transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                      Ver la bienvenida otra vez
                    </button>
                  )}

                  <div className="h-px bg-mm-crd my-2" />

                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-4 py-2 text-sm text-r hover:bg-rl flex items-center gap-2 transition-colors font-bold"
                  >
                    <LogOut className="w-4 h-4" />
                    Cerrar Sesión
                  </button>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
