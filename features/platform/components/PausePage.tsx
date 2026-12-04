'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { LoginModal } from '@/features/auth/components/LoginModal';
import { fechaCompleta } from '@/lib/dates/relative-time';
import { pauseTitle } from '@/lib/platform/pause-rules';
import { usePlatformStatus } from '../hooks/use-platform-status';

/**
 * La pantalla que ve la gente mientras la plataforma está en pausa. No dice si
 * fue por fraude o por un ataque (`pauseTitle`): solo el mensaje que dejó el
 * superadmin y, si la hay, la fecha estimada de regreso.
 *
 * Cuando la plataforma vuelve, regresa sola al inicio.
 */
export function PausePage() {
  const { status } = usePlatformStatus();
  const [ingresando, setIngresando] = useState(false);

  useEffect(() => {
    if (status && !status.paused) window.location.replace('/');
  }, [status]);

  return (
    <main className="flex min-h-screen flex-col bg-tinta text-hueso">
      <header className="px-6 py-6 sm:px-10">
        <BrandLogo tono="oscuro" className="text-2xl" />
      </header>

      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 pb-16 sm:px-10 mm-rise">
        <span className="mb-6 inline-flex w-fit items-center gap-2 rounded-full bg-lima px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-tinta">
          <span className="h-1.5 w-1.5 rounded-full bg-tinta motion-safe:animate-pulse" aria-hidden />
          En pausa
        </span>

        <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-5xl">
          {status ? pauseTitle(status.reason) : 'MercaMesa está en pausa'}
        </h1>

        {status?.publicMessage && (
          <p className="mt-5 whitespace-pre-line text-base leading-relaxed text-hueso/85 sm:text-lg">
            {status.publicMessage}
          </p>
        )}

        {status?.expectedBackAt && (
          <p className="mt-6 text-sm text-hueso/85">
            Regresamos aprox. el{' '}
            <span className="font-mono font-bold text-lima">{fechaCompleta(status.expectedBackAt)}</span>
          </p>
        )}

        <p className="mt-10 border-t border-hueso/15 pt-6 text-sm text-hueso/70">
          Tus pedidos en curso y tu saldo a favor están a salvo. Esta página se actualiza sola cuando volvamos.
        </p>
      </section>

      <footer className="px-6 pb-6 text-right sm:px-10">
        <button
          type="button"
          onClick={() => setIngresando(true)}
          className="text-xs text-hueso/40 underline-offset-2 hover:text-hueso/70 hover:underline"
        >
          Ingreso del equipo
        </button>
      </footer>

      <AnimatePresence>
        {ingresando && <LoginModal isOpen={ingresando} onClose={() => setIngresando(false)} />}
      </AnimatePresence>
    </main>
  );
}
