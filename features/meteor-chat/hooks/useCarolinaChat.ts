'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSession } from '@/features/auth/session-context';
import { widgetDelRol } from '@/lib/meteor-chat/widget';

const REVISAR_CADA_MS = 500;
const ESPERAR_MAXIMO_MS = 15_000;

/**
 * Si el chat de Carolina ya cargó en esta página, y cómo abrirlo. El script de
 * Meteor carga async (`CarolinaChat`): se espera a que exponga `open()`, hasta 15 s.
 */
export function useCarolinaChat() {
  const { hydrated, isLoggedIn, role } = useSession();
  const widget = hydrated && isLoggedIn ? widgetDelRol(role) : null;
  const [disponible, setDisponible] = useState(false);

  useEffect(() => {
    if (!widget) return;
    if (window.$metChat?.open) {
      setDisponible(true);
      return;
    }
    const inicio = Date.now();
    const id = window.setInterval(() => {
      if (window.$metChat?.open) {
        setDisponible(true);
        window.clearInterval(id);
      } else if (Date.now() - inicio > ESPERAR_MAXIMO_MS) {
        window.clearInterval(id);
      }
    }, REVISAR_CADA_MS);
    return () => window.clearInterval(id);
  }, [widget]);

  const abrir = useCallback(() => window.$metChat?.open?.(), []);

  return { widget, disponible: Boolean(widget) && disponible, abrir };
}
