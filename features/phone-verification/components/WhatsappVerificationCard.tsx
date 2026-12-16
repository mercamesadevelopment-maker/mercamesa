'use client';

import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { PhoneVerificationModal } from './PhoneVerificationModal';

/**
 * La invitación a verificar el WhatsApp recién terminado un registro, la misma de
 * Perfil → Mi cuenta. Es opcional: quien no lo haga ahora lo encuentra allá.
 *
 * `prepare` corre antes de pedir el código, para lo que haga falta tener listo:
 * el registro de comprador, por ejemplo, todavía no inició sesión.
 */
export function WhatsappVerificationCard({
  phone,
  prepare,
  className,
}: {
  phone: string;
  prepare?: () => Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpen = async () => {
    setError(null);
    if (prepare) {
      setPreparing(true);
      try {
        await prepare();
      } catch {
        setError('No pudimos abrir la verificación. Hazla después desde Perfil → Mi cuenta.');
        return;
      } finally {
        setPreparing(false);
      }
    }
    setOpen(true);
  };

  return (
    <div className={cn('rounded-2xl border border-mm-crd p-4 text-left', className)}>
      <div className="flex items-start gap-3">
        <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-mm-txw" />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-mm-g">
            {phone}
            <Badge variant={verified ? 'success' : 'warning'}>{verified ? 'Verificado' : 'Sin verificar'}</Badge>
          </p>
          <p className="text-xs text-mm-txs">
            {verified
              ? 'Ya puedes recibir los avisos de MercaMesa por WhatsApp.'
              : 'Verifica tu WhatsApp para recibir los avisos de MercaMesa y hablar con Carolina. También puedes hacerlo después desde tu perfil.'}
          </p>
        </div>
      </div>

      {error && <p className="mt-3 rounded-xl bg-rl px-3 py-2 text-xs text-r">{error}</p>}

      {!verified && (
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="mt-3 w-full"
          loading={preparing}
          onClick={handleOpen}
        >
          Verificar por WhatsApp
        </Button>
      )}

      <PhoneVerificationModal
        isOpen={open}
        phone={phone}
        verified={verified}
        onClose={() => setOpen(false)}
        onVerified={() => setVerified(true)}
      />
    </div>
  );
}
