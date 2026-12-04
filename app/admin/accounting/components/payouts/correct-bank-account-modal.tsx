'use client';

import { useEffect, useState } from 'react';
import { FileText, ShieldCheck } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/form-fields';
import { useBanks } from '../../hooks/use-bank-accounts';
import type { CuentaBancaria } from '../../types/payouts';

/** Los tipos que acepta el archivo por líneas del banco. */
const TIPO_DOC: [string, string][] = [
  ['01', 'Cédula'],
  ['02', 'Cédula de extranjería'],
  ['03', 'NIT'],
  ['04', 'Tarjeta de identidad'],
  ['05', 'Pasaporte'],
];

interface Props {
  cuenta: CuentaBancaria | null;
  onClose: () => void;
  onSave: (id: string, datos: Record<string, unknown>, nota: string) => Promise<void>;
}

type Datos = {
  paymentMethod: 'account' | 'breb';
  brebKey: string;
  bankCode: string;
  accountKind: string;
  accountNumber: string;
  bbvaOfficeCode: string;
  holderDocumentType: string;
  holderDocumentNumber: string;
  holderDocumentDv: string;
  holderName: string;
  holderAddress: string;
  holderEmail: string;
};

const desde = (c: CuentaBancaria): Datos => ({
  paymentMethod: c.paymentMethod,
  brebKey: c.brebKey ?? '',
  bankCode: c.bankCode ?? '',
  accountKind: c.accountKind ?? 'savings',
  accountNumber: c.accountNumber ?? '',
  bbvaOfficeCode: c.bbvaOfficeCode ?? '',
  holderDocumentType: c.holderDocumentType,
  holderDocumentNumber: c.holderDocumentNumber,
  holderDocumentDv: c.holderDocumentDv,
  holderName: c.holderName,
  holderAddress: c.holderAddress,
  holderEmail: c.holderEmail ?? '',
});

/**
 * MercaMesa corrige un dato de una cuenta verificada, contra el certificado
 * bancario del comercio. Se guarda como una cuenta nueva, verificada por quien
 * corrige, y al comercio le llega el aviso con la nota.
 */
export function CorrectBankAccountModal({ cuenta, onClose, onSave }: Props) {
  const { banks, fetchBanks } = useBanks();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  useEffect(() => {
    if (!cuenta) return;
    setDatos(desde(cuenta));
    setNota('');
    setFallo(null);
    fetchBanks();
  }, [cuenta, fetchBanks]);

  const set = (patch: Partial<Datos>) => setDatos((d) => (d ? { ...d, ...patch } : d));

  const guardar = async () => {
    if (!cuenta || !datos) return;
    if (!nota.trim()) {
      setFallo('Escribe qué se corrigió y contra qué documento. El comercio lo va a leer.');
      return;
    }
    setGuardando(true);
    setFallo(null);
    try {
      await onSave(cuenta.id, datos, nota.trim());
      onClose();
    } catch (e: unknown) {
      setFallo(e instanceof Error ? e.message : 'No se pudo corregir la cuenta.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal isOpen={!!cuenta} onClose={onClose} title="Corregir la cuenta" maxWidth="max-w-xl">
      {cuenta && datos && (
        <div className="space-y-5 p-6">
          <div className="flex items-start gap-2.5 rounded-2xl border border-mm-crd/40 bg-mm-gbg/30 p-4">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-mm-txw" />
            <p className="text-xs leading-relaxed text-mm-txs">
              Corrige solo lo que no coincide con el certificado bancario de{' '}
              <span className="font-bold text-mm-g">{cuenta.storeName}</span> (Comercios → Documentos). La cuenta queda
              verificada por ti, los borradores de liquidación pasan a la corregida y el comercio recibe un aviso con tu
              nota.
            </p>
          </div>

          <div className="flex gap-4 text-sm">
            {(['account', 'breb'] as const).map((m) => (
              <label key={m} className="flex cursor-pointer items-center gap-2 text-mm-txs">
                <input type="radio" checked={datos.paymentMethod === m} onChange={() => set({ paymentMethod: m })} />
                {m === 'account' ? 'Cuenta bancaria' : 'Llave Bre-B'}
              </label>
            ))}
          </div>

          {datos.paymentMethod === 'breb' ? (
            <Input label="Llave Bre-B" value={datos.brebKey} onChange={(e) => set({ brebKey: e.target.value })} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Banco" value={datos.bankCode} onChange={(e) => set({ bankCode: e.target.value })}>
                <option value="">Selecciona el banco</option>
                {banks
                  .filter((b) => b.isActive || b.code === datos.bankCode)
                  .map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
              </Select>
              <Select label="Tipo de cuenta" value={datos.accountKind} onChange={(e) => set({ accountKind: e.target.value })}>
                <option value="savings">Ahorros</option>
                <option value="checking">Corriente</option>
              </Select>
              <Input
                label="Número de la cuenta"
                inputMode="numeric"
                value={datos.accountNumber}
                onChange={(e) => set({ accountNumber: e.target.value })}
              />
              {datos.bankCode === '0013' && (
                <Input
                  label="Oficina BBVA"
                  inputMode="numeric"
                  value={datos.bbvaOfficeCode}
                  onChange={(e) => set({ bbvaOfficeCode: e.target.value })}
                />
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Titular" value={datos.holderName} onChange={(e) => set({ holderName: e.target.value })} />
            <Select
              label="Tipo de documento"
              value={datos.holderDocumentType}
              onChange={(e) => set({ holderDocumentType: e.target.value })}
            >
              {TIPO_DOC.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
            <Input
              label="Documento del titular"
              inputMode="numeric"
              value={datos.holderDocumentNumber}
              onChange={(e) => set({ holderDocumentNumber: e.target.value })}
            />
            {datos.holderDocumentType === '03' && (
              <Input
                label="Dígito de verificación"
                maxLength={1}
                value={datos.holderDocumentDv}
                onChange={(e) => set({ holderDocumentDv: e.target.value })}
              />
            )}
            <Input label="Dirección del titular" value={datos.holderAddress} onChange={(e) => set({ holderAddress: e.target.value })} />
            <Input label="Correo del titular" type="email" value={datos.holderEmail} onChange={(e) => set({ holderEmail: e.target.value })} />
          </div>

          <Textarea
            label="Qué se corrigió"
            hint="Obligatorio. Le llega al comercio tal cual."
            rows={2}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ej: el número terminaba en 46, no en 45, según el certificado del 3 de diciembre."
          />

          {fallo && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{fallo}</div>}

          <div className="flex justify-end gap-3 border-t border-mm-crd/40 pt-4">
            <Button variant="outline" onClick={onClose} disabled={guardando}>
              Cancelar
            </Button>
            <Button onClick={guardar} loading={guardando}>
              <ShieldCheck className="mr-1.5 h-4 w-4" />
              Guardar corrección
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
