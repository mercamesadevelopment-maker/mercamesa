'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, MailWarning } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/ui/brand-logo';
import { openInvitationLink, previewInvitation, type InvitationPreview } from '../services/accept-invite.service';

/**
 * Lo primero que ve quien abre el correo de invitación: a qué la invitaron y
 * «Aceptar invitación». Recién al tocarlo se genera el enlace de acceso de
 * Supabase, que vence a la hora, y la página la lleva a él; vuelve aquí con la
 * sesión y sigue el formulario de siempre.
 *
 * El botón también protege el enlace del filtro de algunos correos (Outlook),
 * que abre los enlaces antes que la persona: abrir esta página no gasta nada.
 */
export function InvitationGate({ token }: { token: string }) {
  const router = useRouter();
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [abriendo, setAbriendo] = useState(false);

  useEffect(() => {
    previewInvitation(token)
      .then((p) => {
        setPreview(p);
        if (p.state !== 'vigente') setMensaje(p.message);
      })
      .catch((e) => setMensaje(e instanceof Error ? e.message : 'No pudimos leer la invitación.'));
  }, [token]);

  const aceptar = async () => {
    setAbriendo(true);
    try {
      const r = await openInvitationLink(token);
      if ('actionLink' in r) {
        window.location.href = r.actionLink;
        return;
      }
      setMensaje(r.message);
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo abrir la invitación.');
    }
    setAbriendo(false);
  };

  const destino =
    preview?.storeName ?? preview?.marketplaceName ?? (preview?.invitationType === 'admin' ? 'la administración de MercaMesa' : 'MercaMesa');

  return (
    <div className="min-h-screen bg-hueso flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-mm-crd rounded-[32px] shadow-2xl p-8 flex flex-col items-center text-center">
        <BrandLogo className="text-3xl mb-8" />

        {!preview && !mensaje ? (
          <div className="w-10 h-10 border-4 border-mm-gll border-t-mm-g rounded-full animate-spin" />
        ) : mensaje ? (
          <>
            <div className="w-16 h-16 bg-amber-50 border border-amber-200 rounded-full flex items-center justify-center text-amber-600 mb-4">
              <MailWarning className="w-8 h-8" />
            </div>
            <p className="text-sm text-mm-txs leading-relaxed mb-6">{mensaje}</p>
            <Button onClick={() => router.push('/')} className="w-full">
              Ir al inicio
            </Button>
          </>
        ) : (
          <>
            <div className="w-16 h-16 bg-mm-gbg rounded-full flex items-center justify-center text-mm-g mb-4">
              <Mail className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-display text-mm-g mb-3">Te invitaron a {destino}</h2>
            <p className="text-sm text-mm-txs leading-relaxed mb-6">
              {preview?.roleLabel && (
                <>
                  Con el rol de <span className="font-bold text-mm-g">{preview.roleLabel}</span>.{' '}
                </>
              )}
              La invitación es para <span className="font-mono">{preview?.email}</span>. Al aceptarla, completas tus datos
              y defines tu contraseña.
            </p>
            <Button onClick={aceptar} loading={abriendo} className="w-full py-4 text-lg">
              Aceptar invitación
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
