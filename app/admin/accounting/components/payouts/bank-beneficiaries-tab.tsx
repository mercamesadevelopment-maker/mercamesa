'use client';

import { useEffect, useState } from 'react';
import { Loader2, FileText, Download, CheckCircle2, XCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { cn } from '@/lib/utils/cn';
import { fechaCorta, fechaCompleta } from '@/lib/dates/relative-time';
import { useBankBeneficiaries } from '../../hooks/use-bank-beneficiaries';
import type { ArchivoBeneficiarios, LlaveEnInscripcion } from '../../types/payouts';

const TIPO_LLAVE: Record<string, string> = { celular: 'Celular', identificacion: 'Identificación' };

const ESTADO_ARCHIVO: Record<ArchivoBeneficiarios['status'], { label: string; clase: string }> = {
  enviado: { label: 'Esperando al banco', clase: 'bg-amber-100 text-amber-800' },
  inscrito: { label: 'Inscritas', clase: 'bg-mm-gbg text-mm-g' },
  rechazado: { label: 'Rechazado', clase: 'bg-rl text-r' },
};

type Confirmando =
  | { accion: 'generar' }
  | { accion: 'inscrito' | 'rechazado'; archivo: ArchivoBeneficiarios };

/**
 * La inscripción de las llaves Bre-B como beneficiarios en BBVA
 * (`lib/payouts/beneficiaries.ts`): lo pendiente, el botón que arma el archivo y
 * el historial, donde se confirma lo que respondió el banco.
 */
export function BankBeneficiariesTab() {
  const { resumen, loading, error, cargar, generar, confirmar, descargar } = useBankBeneficiaries();
  const [trabajando, setTrabajando] = useState(false);
  const [confirmando, setConfirmando] = useState<Confirmando | null>(null);
  const [aviso, setAviso] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => { cargar(); }, [cargar]);

  const conError = (e: unknown) =>
    setAviso({ title: 'No se pudo completar', message: e instanceof Error ? e.message : 'Error inesperado' });

  const ejecutar = async () => {
    if (!confirmando) return;
    setTrabajando(true);
    try {
      if (confirmando.accion === 'generar') {
        const r = await generar();
        setAviso({
          title: 'Archivo generado',
          message:
            `Se descargó ${r.fileName}: ${r.altas} llave(s) para inscribir y ${r.bajas} para dar de baja. ` +
            'Súbelo al portal de BBVA y, cuando el banco responda, confírmalo en el historial.',
        });
      } else {
        await confirmar(confirmando.archivo.id, confirmando.accion);
      }
    } catch (e) {
      conError(e);
    } finally {
      setConfirmando(null);
      setTrabajando(false);
    }
  };

  if (loading && !resumen) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-mm-txw" />
      </div>
    );
  }

  const pendientes = (resumen?.porInscribir.length ?? 0) + (resumen?.porRetirar.length ?? 0);

  return (
    <div className="space-y-6">
      {error && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{error}</div>}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setConfirmando({ accion: 'generar' })} disabled={pendientes === 0} loading={trabajando}>
          <FileText className="mr-1.5 h-4 w-4" />
          Generar archivo de beneficiarios ({pendientes})
        </Button>
        <Button variant="outline" onClick={() => cargar()}>
          <RefreshCw className="h-4 w-4" />
        </Button>
        {resumen && (
          <span className="text-xs text-mm-txw">
            {resumen.inscritas} inscrita(s) · {resumen.enviadas.length} esperando al banco
          </span>
        )}
      </div>

      {resumen && (
        <>
          <Lista titulo="Por inscribir" vacio="No hay llaves nuevas por inscribir." llaves={resumen.porInscribir} />
          {resumen.porRetirar.length > 0 && (
            <Lista titulo="Por dar de baja (la tienda dejó de usarlas)" llaves={resumen.porRetirar} />
          )}
          {resumen.sinTipo.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-amber-800">
                <AlertTriangle className="h-4 w-4" />
                {resumen.sinTipo.length} llave(s) que el banco no acepta
              </h3>
              <p className="mb-2 text-xs text-mm-txw">
                No son un celular ni el documento del titular, y el archivo solo acepta esos dos tipos. La
                tienda tiene que registrar una llave de celular o de cédula, o una cuenta bancaria.
              </p>
              <Filas llaves={resumen.sinTipo} />
            </div>
          )}

          <div>
            <h3 className="mb-2 text-sm font-bold text-mm-g">Archivos generados</h3>
            {resumen.archivos.length === 0 ? (
              <p className="py-6 text-center text-sm text-mm-txw">Todavía no se ha generado ninguno.</p>
            ) : (
              <div className="divide-y divide-mm-crd/40 rounded-2xl border border-mm-crd">
                {resumen.archivos.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-mm-g">{a.fileName}</p>
                      <p className="text-xs text-mm-txw" title={fechaCompleta(a.createdAt)}>
                        {fechaCorta(a.createdAt)} · {a.createdByName ?? '—'} · {a.altas} alta(s), {a.bajas} baja(s)
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', ESTADO_ARCHIVO[a.status].clase)}>
                        {ESTADO_ARCHIVO[a.status].label}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          try { await descargar(a.id, a.fileName); } catch (e) { conError(e); }
                        }}
                      >
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Descargar
                      </Button>
                      {a.status === 'enviado' && (
                        <>
                          <Button size="sm" onClick={() => setConfirmando({ accion: 'inscrito', archivo: a })}>
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                            El banco las inscribió
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-r/40 text-r hover:bg-rl"
                            onClick={() => setConfirmando({ accion: 'rechazado', archivo: a })}
                          >
                            <XCircle className="mr-1.5 h-3.5 w-3.5" />
                            Lo rechazó
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={!!confirmando}
        onClose={() => setConfirmando(null)}
        onConfirm={ejecutar}
        isLoading={trabajando}
        variant={confirmando?.accion === 'rechazado' ? 'danger' : 'warning'}
        title={
          confirmando?.accion === 'generar'
            ? 'Generar el archivo de beneficiarios'
            : confirmando?.accion === 'inscrito'
              ? 'El banco inscribió las llaves'
              : 'El banco rechazó el archivo'
        }
        confirmText={confirmando?.accion === 'generar' ? 'Sí, generar' : 'Sí, confirmar'}
        message={
          confirmando?.accion === 'generar'
            ? `Se arma el archivo con ${resumen?.porInscribir.length ?? 0} llave(s) para inscribir y ${resumen?.porRetirar.length ?? 0} para dar de baja, y se descarga. Las nuevas quedan «esperando al banco» hasta que confirmes la respuesta.`
            : confirmando?.accion === 'inscrito'
              ? `Las llaves de ${confirmando.archivo.fileName} quedan inscritas y sus tiendas entran a la próxima dispersión. Hazlo solo cuando el portal de BBVA las muestre inscritas.`
              : confirmando
                ? `Las llaves de ${confirmando.archivo.fileName} vuelven a quedar por inscribir (y las bajas, por retirar) para el siguiente archivo.`
                : ''
        }
      />

      <ConfirmModal
        isOpen={!!aviso}
        onClose={() => setAviso(null)}
        onConfirm={() => setAviso(null)}
        variant="info"
        hideCancel
        confirmText="Entendido"
        title={aviso?.title ?? ''}
        message={aviso?.message ?? ''}
      />
    </div>
  );
}

function Lista({ titulo, vacio, llaves }: { titulo: string; vacio?: string; llaves: LlaveEnInscripcion[] }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-bold text-mm-g">
        {titulo} ({llaves.length})
      </h3>
      {llaves.length === 0 ? <p className="py-4 text-center text-sm text-mm-txw">{vacio}</p> : <Filas llaves={llaves} />}
    </div>
  );
}

function Filas({ llaves }: { llaves: LlaveEnInscripcion[] }) {
  return (
    <div className="divide-y divide-mm-crd/40 rounded-2xl border border-mm-crd">
      {llaves.map((l) => (
        <div key={l.bankAccountId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm">
          <div className="min-w-0">
            <p className="font-bold text-mm-g">{l.storeName}</p>
            <p className="text-xs text-mm-txw">
              {l.holderName} · documento {l.documentNumber}
            </p>
          </div>
          <span className="font-mono text-xs text-mm-txs">
            {l.keyType ? TIPO_LLAVE[l.keyType] : 'Tipo desconocido'} · {l.key}
          </span>
        </div>
      ))}
    </div>
  );
}
