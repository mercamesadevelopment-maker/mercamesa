import { formatCOP } from '@/lib/utils/format';
import type { MoneyFlow as Flow } from '@/lib/accounting/payment-detail-rules';

function Fila({ label, value, hint, strong }: { label: string; value: number; hint?: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <span className={strong ? 'font-bold text-mm-g' : 'text-mm-txs'}>
        {label}
        {hint && <span className="block text-xs text-mm-txw">{hint}</span>}
      </span>
      <span className={`font-mono ${strong ? 'font-bold text-mm-g' : 'text-mm-txs'}`}>{formatCOP(value)}</span>
    </div>
  );
}

/** A dónde fue lo que se cobró: devoluciones, comercios, domicilio y lo que queda para MercaMesa. */
export function MoneyFlow({ flow }: { flow: Flow }) {
  if (!flow.pagado) {
    return (
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-mm-g">A dónde fue la plata</h3>
        <p className="rounded-2xl border border-mm-crd p-4 text-sm text-mm-txs">
          Este pedido no se pagó: no se cobró nada ni hay nada que repartir. Si apartó saldo a favor, volvió al comprador.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-mm-g">A dónde fue la plata</h3>
      <div className="rounded-2xl border border-mm-crd p-4 text-sm">
        <Fila label="Cobrado al comprador" value={flow.cobrado} strong />
        {flow.devueltoASaldo > 0 && <Fila label="Devuelto al saldo a favor" value={-flow.devueltoASaldo} />}
        {flow.devueltoEnDinero > 0 && <Fila label="Devuelto en dinero" value={-flow.devueltoEnDinero} />}
        <Fila
          label="Para los comercios"
          value={-flow.paraComercios}
          hint={`Pagado ${formatCOP(flow.pagadoAComercios)} · pendiente ${formatCOP(flow.pendienteAComercios)}`}
        />
        {flow.domicilioPibox > 0 && <Fila label="Domicilio (Pibox)" value={-flow.domicilioPibox} />}
        {flow.sinDestino > 0 && (
          <Fila
            label="Cobrado sin destino"
            value={-flow.sinDestino}
            hint="De partes canceladas o de un domicilio que no se usó, y no se le devolvió al comprador"
          />
        )}
        <div className="mt-2 border-t border-mm-crd pt-2">
          <Fila
            label="Queda para MercaMesa"
            value={flow.paraMercaMesa}
            hint={
              flow.asumidoPorMercaMesa > 0
                ? `Comisiones y mensajes que no se devolvieron, menos ${formatCOP(flow.asumidoPorMercaMesa)} de devoluciones que asumió`
                : 'Comisiones y mensajes que no se devolvieron'
            }
            strong
          />
        </div>
        {flow.sinDestino > 0 && (
          <p className="mt-2 rounded-xl bg-rl p-3 text-xs text-r">
            Se cobraron {formatCOP(flow.sinDestino)} que no fueron a ningún comercio ni a Pibox y no se le devolvieron al
            comprador. Revisa si hay que hacerle la devolución.
          </p>
        )}
        {!flow.cuadra && (
          <p className="mt-2 text-xs text-r">
            No cuadra: lo que queda para MercaMesa difiere en {formatCOP(flow.diferencia)} de sus comisiones y mensajes.
            Revisa este pedido.
          </p>
        )}
      </div>
    </section>
  );
}
