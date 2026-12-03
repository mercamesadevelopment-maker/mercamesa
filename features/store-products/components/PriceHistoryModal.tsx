"use client";

import { useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { Modal } from "@/components/ui/modal/modal";
import { ConfirmModal } from "@/components/ui/confirm-modal/ConfirmModal";
import { formatCOP } from "@/lib/utils/format";
import {
  PRICE_FIELD_LABEL,
  PRICE_ORIGIN_LABEL,
  type PriceChange,
} from "@/lib/store-products/price-history-rules";
import { usePriceHistory } from "../hooks/usePriceHistory";

interface PriceHistoryModalProps {
  /** `store_products.id` y nombre del producto; null cierra el modal. */
  product: { id: string; name: string } | null;
  onClose: () => void;
  /** Después de revertir, para que la pantalla recargue sus productos. */
  onReverted?: () => void;
}

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-CO", {
    timeZone: "America/Bogota",
    dateStyle: "medium",
    timeStyle: "short",
  });

/** Un mayorista vacío no es $0: es «sin mayorista». */
const valor = (c: PriceChange, v: number | null) =>
  v === null && c.field === "wholesale_price" ? "Sin mayorista" : formatCOP(v);

/**
 * Historial de precios de un producto de tienda: quién cambió el precio o el
 * mayorista, cuándo, y de cuánto a cuánto. Lo usan el tendero («Mis productos»)
 * y el admin (Inventarios consolidados).
 */
export function PriceHistoryModal({
  product,
  onClose,
  onReverted,
}: PriceHistoryModalProps) {
  const { changes, loading, error, reverting, revert } = usePriceHistory(
    product?.id ?? null,
    onReverted,
  );
  const [target, setTarget] = useState<PriceChange | null>(null);
  const [revertError, setRevertError] = useState<string | null>(null);

  const confirmar = async () => {
    if (!target) return;
    const e = await revert(target.id);
    setTarget(null);
    setRevertError(e);
  };

  return (
    <>
      <Modal
        isOpen={!!product}
        onClose={onClose}
        title={`Historial de precios · ${product?.name ?? ""}`}
        maxWidth="max-w-3xl"
      >
        <div className="px-6 pb-6">
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-mm-g" />
            </div>
          ) : error ? (
            <p className="py-6 text-center text-sm text-r">{error}</p>
          ) : changes.length === 0 ? (
            <p className="py-6 text-center text-sm text-mm-txs">
              Este producto no tiene cambios de precio registrados todavía.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-mm-crd text-left font-mono text-[11px] uppercase text-mm-txs">
                    <th className="py-2 pr-3">Fecha</th>
                    <th className="py-2 pr-3">Campo</th>
                    <th className="py-2 pr-3">Antes → ahora</th>
                    <th className="py-2 pr-3">Quién</th>
                    <th className="py-2 pr-3">Desde</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {changes.map((c) => (
                    <tr
                      key={c.id}
                      className="border-b border-mm-crd/60 last:border-0"
                    >
                      <td className="py-2 pr-3 font-mono text-xs text-mm-txs whitespace-nowrap">
                        {fecha(c.createdAt)}
                      </td>
                      <td className="py-2 pr-3">
                        {PRICE_FIELD_LABEL[c.field]}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        <span className="text-mm-txs line-through">
                          {valor(c, c.oldValue)}
                        </span>
                        {" → "}
                        <span className="font-bold text-mm-g">
                          {valor(c, c.newValue)}
                        </span>
                      </td>
                      <td className="py-2 pr-3">{c.changedByName ?? "—"}</td>
                      <td className="py-2 pr-3 text-mm-txs">
                        {PRICE_ORIGIN_LABEL[c.origin] ?? c.origin}
                      </td>
                      <td className="py-2 text-right">
                        {c.canRevert && (
                          <button
                            type="button"
                            onClick={() => setTarget(c)}
                            disabled={reverting}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-arcilla-oscura hover:bg-mm-gbg disabled:opacity-50"
                            title="Volver al valor anterior"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Revertir
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-mm-txw">
                Solo se puede revertir el último cambio de cada campo: si
                alguien cambió el precio después, se revierte primero ese.
              </p>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmModal
        isOpen={!!target}
        onClose={() => setTarget(null)}
        onConfirm={confirmar}
        title="Revertir cambio de precio"
        message={
          target
            ? `${PRICE_FIELD_LABEL[target.field]} vuelve de ${valor(target, target.newValue)} a ${valor(target, target.oldValue)}. Queda registrado como una reversión.`
            : ""
        }
        confirmText="Revertir"
        variant="warning"
        isLoading={reverting}
      />

      <ConfirmModal
        isOpen={!!revertError}
        onClose={() => setRevertError(null)}
        onConfirm={() => setRevertError(null)}
        title="No se pudo revertir"
        message={revertError ?? ""}
        variant="warning"
        confirmText="Entendido"
        hideCancel
      />
    </>
  );
}
