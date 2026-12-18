'use client';

import { useEffect, useRef } from 'react';
import { useSession } from '@/features/auth/session-context';
import { getMeteorChatPublicToken } from '@/lib/env';
import { widgetDelRol } from '@/lib/meteor-chat/widget';
import { fetchChatToken } from '../services/chat-token.service';
import { ajustarPanelMovil } from '../utils/ajustar-panel-movil';

const SCRIPT_ID = 'met-chat-carolina';
const SCRIPT_SRC = 'https://api.met.meteor.com.co/widget/v1.js';

declare global {
  interface Window {
    $metChat?: {
      token: string;
      identity: { getToken: () => Promise<string | null> };
      open?: () => void;
      close?: () => void;
      toggle?: () => void;
    };
  }
}

/**
 * El chat de Carolina (Meteor): el de compradores para el comprador y el de
 * comercios para el comercio; nadie más. Se carga una sola vez por página y solo
 * con sesión: el widget pide el token del usuario a nuestra ruta
 * (`app/api/chat-carolina`). Si la sesión con la que se cargó se cierra (o cambia
 * de usuario), la página se recarga entera: el widget no se puede descargar, y
 * así el chat no queda abierto para el siguiente.
 */
export function CarolinaChat() {
  const { hydrated, isLoggedIn, role, profile } = useSession();
  const widget = hydrated && isLoggedIn ? widgetDelRol(role) : null;
  const token = widget ? getMeteorChatPublicToken(widget) : null;
  const userId = profile.id || null;
  const cargadoPara = useRef<string | null>(null);

  // Cerró sesión o entró otra persona con el chat ya cargado: recarga entera.
  useEffect(() => {
    if (!hydrated || !cargadoPara.current) return;
    if (!isLoggedIn || cargadoPara.current !== `${userId}:${widget}`) window.location.assign('/');
  }, [hydrated, isLoggedIn, userId, widget]);

  useEffect(() => {
    if (!widget || !token) return;
    if (!document.getElementById(SCRIPT_ID)) {
      cargadoPara.current = `${userId}:${widget}`;
      window.$metChat = { token, identity: { getToken: () => fetchChatToken(widget) } };
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.async = true;
      script.src = SCRIPT_SRC;
      document.head.appendChild(script);
    }
    // En celular el panel del widget quedaba bajito y pegado arriba: ver el archivo.
    return ajustarPanelMovil();
  }, [widget, token]);

  return null;
}
