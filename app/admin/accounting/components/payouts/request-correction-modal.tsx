'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/form-fields';
import type { CuentaBancaria } from '../../types/payouts';

interface Props {
  cuenta: CuentaBancaria | null;
  onClose: () => void;
  /** El rechazo de la verificación, con el motivo: detiene los pagos y avisa al comercio. */
  onConfirm: (id: string, motivo: string) => Promise<void>;
}

/** Le pide al comercio que corrija su cuenta verificada. Mientras tanto no se le paga. */
export function RequestCorrectionModal({ cuenta, onClose, onConfirm }: Props) {
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  useEffect(() => {
    setMotivo('');
    setFallo(null);
  }, [cuenta]);

  const enviar = async () => {
    if (!cuenta) return;
    if (!motivo.trim()) {
      setFallo('Escribe qué hay que corregir, para que el comercio lo sepa.');
      return;
    }
    setEnviando(true);
    setFallo(null);
    try {
      await onConfirm(cuenta.id, motivo.trim());
      onClose();
    } catch (e: unknown) {
      setFallo(e instanceof Error ? e.message : 'No se pudo enviar.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal isOpen={!!cuenta} onClose={onClose} title="Pedir corrección al comercio" maxWidth="max-w-lg">
      {cuenta && (
        <div className="space-y-5 p-6">
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-xs leading-relaxed text-amber-900">
              La cuenta de <span className="font-bold">{cuenta.storeName}</span> pasa a «Rechazada». Los pagos a este
              comercio se detienen hasta que registre la cuenta corregida y se verifique. Le llega un aviso en la app y
              un correo con lo que escribas.
            </p>
          </div>

          <Textarea
            label="Qué hay que corregir"
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej: el nombre del titular no coincide con el del certificado bancario."
          />

          {fallo && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{fallo}</div>}

          <div className="flex justify-end gap-3 border-t border-mm-crd/40 pt-4">
            <Button variant="outline" onClick={onClose} disabled={enviando}>
              Cancelar
            </Button>
            <Button className="bg-r hover:bg-r/90" onClick={enviar} loading={enviando}>
              Pedir corrección
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
