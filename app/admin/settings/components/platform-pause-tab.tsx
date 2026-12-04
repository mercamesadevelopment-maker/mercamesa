'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Power } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Select, Textarea } from '@/components/ui/form-fields';
import { Modal } from '@/components/ui/modal/modal';
import { cn } from '@/lib/utils/cn';
import { fechaCompleta } from '@/lib/dates/relative-time';
import {
  PAUSE_MESSAGE_MAX,
  PAUSE_REASON_INFO,
  PAUSE_REASONS,
  isPauseReason,
  pauseTitle,
  type PauseReason,
} from '@/lib/platform/pause-rules';
import { usePlatformPause, type PauseForm } from '../hooks/use-platform-pause';

const PALABRA_DE_CONFIRMACION = 'APAGAR';

/**
 * Apagar y encender la plataforma. Solo la ve el superadmin, que es también el
 * único que entra mientras está en pausa.
 */
export function PlatformPauseTab() {
  const { history, vigente, paused, loading, error, fetchHistory, pausar, reactivar } = usePlatformPause();
  const [modal, setModal] = useState<'pausar' | 'reactivar' | null>(null);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  if (loading && history.length === 0) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-mm-txw" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{error}</div>}

      <div
        className={cn(
          'flex flex-col gap-5 rounded-3xl border p-6 sm:flex-row sm:items-center sm:justify-between',
          paused ? 'border-r/30 bg-rl' : 'border-mm-crd bg-white'
        )}
      >
        <div className="flex items-start gap-4">
          <div
            className={cn(
              'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
              paused ? 'bg-r text-white' : 'bg-lima text-tinta'
            )}
          >
            <Power className="h-6 w-6" />
          </div>
          <div>
            <p className="text-lg font-bold text-mm-g">{paused ? 'Plataforma en pausa' : 'Plataforma encendida'}</p>
            {paused && vigente ? (
              <div className="mt-1 space-y-0.5 text-xs text-mm-txs">
                <p>
                  Desde el {fechaCompleta(vigente.createdAt)}
                  {vigente.changedByName && ` · por ${vigente.changedByName}`}
                  {vigente.reason && isPauseReason(vigente.reason) && ` · ${PAUSE_REASON_INFO[vigente.reason].label}`}
                </p>
                {vigente.expectedBackAt && <p>Regreso estimado: {fechaCompleta(vigente.expectedBackAt)}</p>}
                <p className="italic">«{vigente.publicMessage}»</p>
              </div>
            ) : (
              <p className="mt-1 text-xs text-mm-txs">Todos los usuarios entran con normalidad.</p>
            )}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={!paused}
          aria-label={paused ? 'Reactivar la plataforma' : 'Apagar la plataforma'}
          onClick={() => setModal(paused ? 'reactivar' : 'pausar')}
          className={cn(
            'relative inline-flex h-9 w-16 shrink-0 cursor-pointer items-center rounded-full transition-colors',
            paused ? 'bg-mm-crd' : 'bg-tinta'
          )}
        >
          <span
            className={cn(
              'inline-block h-7 w-7 rounded-full bg-white shadow transition-transform',
              paused ? 'translate-x-1' : 'translate-x-8'
            )}
          />
        </button>
      </div>

      {history.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-mm-g">Historial</h3>
          <div className="divide-y divide-mm-crd/40 rounded-2xl border border-mm-crd">
            {history.map((h) => (
              <div key={h.id} className="flex flex-col gap-1 px-4 py-3 text-xs sm:flex-row sm:items-start sm:gap-4">
                <Badge variant={h.paused ? 'error' : 'success'} className="w-fit whitespace-nowrap">
                  {h.paused ? 'Apagada' : 'Encendida'}
                </Badge>
                <div className="min-w-0">
                  <p className="text-mm-txs">
                    {fechaCompleta(h.createdAt)}
                    {h.changedByName && ` · ${h.changedByName}`}
                    {h.reason && isPauseReason(h.reason) && ` · ${PAUSE_REASON_INFO[h.reason].label}`}
                  </p>
                  {h.internalNote && <p className="break-words text-mm-txw">Nota: {h.internalNote}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {modal === 'pausar' && <PausarModal onClose={() => setModal(null)} onConfirm={pausar} />}
      {modal === 'reactivar' && <ReactivarModal onClose={() => setModal(null)} onConfirm={reactivar} />}
    </div>
  );
}

function PausarModal({ onClose, onConfirm }: { onClose: () => void; onConfirm: (form: PauseForm) => Promise<void> }) {
  const [reason, setReason] = useState<PauseReason>('mejoras');
  const [publicMessage, setPublicMessage] = useState(PAUSE_REASON_INFO.mejoras.suggestedMessage);
  const [regreso, setRegreso] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  // Cambiar el motivo trae su mensaje sugerido, salvo que ya se haya escrito otro.
  const cambiarMotivo = (nuevo: PauseReason) => {
    const sugeridos = PAUSE_REASONS.map((r) => PAUSE_REASON_INFO[r].suggestedMessage);
    if (!publicMessage.trim() || sugeridos.includes(publicMessage)) {
      setPublicMessage(PAUSE_REASON_INFO[nuevo].suggestedMessage);
    }
    setReason(nuevo);
  };

  const listo = confirmacion.trim().toUpperCase() === PALABRA_DE_CONFIRMACION && publicMessage.trim() !== '';

  const enviar = async () => {
    setTrabajando(true);
    setFallo(null);
    try {
      await onConfirm({
        reason,
        publicMessage,
        // `datetime-local` viene en la hora del navegador; se manda en ISO.
        expectedBackAt: regreso ? new Date(regreso).toISOString() : '',
        internalNote,
      });
      onClose();
    } catch (e: unknown) {
      setFallo(e instanceof Error ? e.message : 'No se pudo apagar la plataforma.');
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Apagar la plataforma" maxWidth="max-w-xl">
      <div className="space-y-5 p-6">
        <div className="flex items-start gap-2.5 rounded-2xl border border-r/30 bg-rl p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-r" />
          <p className="text-xs leading-relaxed text-r">
            Nadie excepto el superadmin podrá entrar: ni compradores, ni comerciantes, ni el resto del equipo. Carolina
            tampoco atiende. Los comerciantes no podrán avanzar los pedidos en curso. Los pagos que ya se hicieron y los
            mensajeros que ya van en camino se siguen registrando.
          </p>
        </div>

        <Select label="Motivo" value={reason} onChange={(e) => cambiarMotivo(e.target.value as PauseReason)}>
          {PAUSE_REASONS.map((r) => (
            <option key={r} value={r}>
              {PAUSE_REASON_INFO[r].label}
            </option>
          ))}
        </Select>

        <Textarea
          label="Mensaje para los usuarios"
          value={publicMessage}
          maxLength={PAUSE_MESSAGE_MAX}
          rows={3}
          onChange={(e) => setPublicMessage(e.target.value)}
          hint={`${publicMessage.length}/${PAUSE_MESSAGE_MAX}`}
        />

        <Input
          label="Regreso estimado (opcional)"
          type="datetime-local"
          value={regreso}
          onChange={(e) => setRegreso(e.target.value)}
        />

        <div className="rounded-2xl bg-tinta p-5 text-hueso">
          <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-lima">Así lo verán</p>
          <p className="font-display text-lg font-extrabold">{pauseTitle(reason)}</p>
          <p className="mt-1 whitespace-pre-line text-xs text-hueso/85">{publicMessage}</p>
          {regreso && (
            <p className="mt-2 text-xs text-hueso/85">
              Regresamos aprox. el <span className="font-mono text-lima">{fechaCompleta(new Date(regreso).toISOString())}</span>
            </p>
          )}
          {(reason === 'fraude' || reason === 'ciberataque') && (
            <p className="mt-3 text-[11px] text-hueso/60">El motivo no se le muestra a la gente.</p>
          )}
        </div>

        <Textarea
          label="Nota interna (opcional)"
          value={internalNote}
          rows={2}
          onChange={(e) => setInternalNote(e.target.value)}
          hint="Solo la ve el superadmin en el historial."
        />

        <Input
          label={`Escribe ${PALABRA_DE_CONFIRMACION} para confirmar`}
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
          autoComplete="off"
        />

        {fallo && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{fallo}</div>}

        <div className="flex justify-end gap-3 border-t border-mm-crd/40 pt-4">
          <Button variant="outline" onClick={onClose} disabled={trabajando}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={enviar} loading={trabajando} disabled={!listo}>
            Apagar la plataforma
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ReactivarModal({ onClose, onConfirm }: { onClose: () => void; onConfirm: (nota: string) => Promise<void> }) {
  const [nota, setNota] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  const enviar = async () => {
    setTrabajando(true);
    setFallo(null);
    try {
      await onConfirm(nota);
      onClose();
    } catch (e: unknown) {
      setFallo(e instanceof Error ? e.message : 'No se pudo reactivar la plataforma.');
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Reactivar la plataforma" maxWidth="max-w-lg">
      <div className="space-y-5 p-6">
        <p className="text-sm text-mm-txs">
          Todos vuelven a entrar y Carolina vuelve a atender. Quien esté en la pantalla de pausa vuelve al inicio solo,
          en menos de un minuto.
        </p>
        <Textarea label="Nota interna (opcional)" value={nota} rows={2} onChange={(e) => setNota(e.target.value)} />
        {fallo && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{fallo}</div>}
        <div className="flex justify-end gap-3 border-t border-mm-crd/40 pt-4">
          <Button variant="outline" onClick={onClose} disabled={trabajando}>
            Cancelar
          </Button>
          <Button onClick={enviar} loading={trabajando}>
            Reactivar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
