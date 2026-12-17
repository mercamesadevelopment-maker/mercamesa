"use client";

import React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ShoppingCart,
  ShoppingBag,
  X,
  AlertTriangle,
  ChevronLeft,
  ShieldCheck,
  Tag,
  Trash2,
} from "lucide-react";
import { Disclosure } from "@/components/ui/disclosure/Disclosure";
import {
  SECURITY_NOTICE_TITLE,
  SECURITY_NOTICE_SUMMARY,
  SECURITY_NOTICE_DETAILS,
} from "@/lib/copy/security-notice";
import { useCheckout, mensajeMinimo } from "../hooks/useCheckout";
import { useCart } from "../hooks/use-cart";
import { usePayableOrder } from "../hooks/use-payable-order";
import Link from "next/link";
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import { buyerInvoiceConcepts } from '@/lib/pricing/buyer-concepts';
import { etaLabel } from '@/lib/pibox/eta';
import { OWN_DELIVERY_LABEL, PAY_ON_DELIVERY_LABEL, storeDeliveryFeeLabel } from '@/lib/delivery/own-delivery';
import { ConfirmModal } from "@/components/ui/confirm-modal/ConfirmModal";
import { QuantityStepper } from "@/components/ui/quantity-stepper/QuantityStepper";
import { DeliveryAddressSelector } from "./DeliveryAddressSelector";
import { DiscountSummary } from "./DiscountSummary";
import { CartItemPrice } from "./CartItemPrice";
import { CART_SAVINGS_LABEL } from "@/lib/copy/discount-notice";
import { CARD_TOKENIZATION_ENABLED } from "@/features/payment/config";
import { CartItem } from "@/features/cart/types/cart.types";
import { maxQtyFor, offerLimitLabel } from "@/lib/offers/offer-limit";
import { productMinimumMessage } from "@/lib/orders/product-minimum";

interface CartPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type CheckoutStep = 1 | 2;

const STEPS: { id: CheckoutStep; label: string }[] = [
  { id: 1, label: "Productos" },
  { id: 2, label: "Entrega y pago" },
];

export function CartPanel({ isOpen, onClose }: CartPanelProps) {
  const { cart, updateCartQty, updateCartItemNotes, clearCart } = useCart();
  const {
    isPlacingOrder,
    errorMessage,
    cartByStore,
    subtotal,
    savings,
    creditBalance,
    useCredit,
    setUseCredit,
    creditToApply,
    totalToPay,
    quote,
    isQuoting,
    quoteError,
    canPlaceOrder,
    minPrice,
    belowMinimum,
    productShortfalls,
    isBelowProductMinimum,
    getPrice,
    handlePlaceOrder,
    saveCard,
    setSaveCard,
    savedPaymentMethods,
    paymentChoice,
    setPaymentChoice,
    selectedPaymentMethodId,
    setSelectedPaymentMethodId,
    selectedAddressId,
    setSelectedAddressId,
  } = useCheckout();

  const [deletingItem, setDeletingItem] = React.useState<CartItem | null>(null);
  const [confirmingClear, setConfirmingClear] = React.useState(false);
  const savingsByItem = new Map(savings.lines.map((l) => [l.item.id, l]));
  const [step, setStep] = React.useState<CheckoutStep>(1);
  /**
   * La dirección elegida tiene punto en el mapa.
   *
   * Sin coordenadas Pibox solo geocodifica 6 ciudades, así que un pedido a
   * Sabaneta o Envigado se cae al confirmar. Es mejor bloquearlo acá, con el
   * botón "Completar ubicación" a la vista, que dejarlo pagar y fallar después.
   */
  const [addressReady, setAddressReady] = React.useState(false);

  const isEmpty = cartByStore.length === 0;
  const hasPendingPayment = usePayableOrder(isOpen);

  // Al cerrar el panel se vuelve al inicio, para no reabrirlo a mitad del flujo.
  React.useEffect(() => {
    if (!isOpen) setStep(1);
  }, [isOpen]);

  // Si el carrito se vacía estando en el paso 2 (p. ej. al quitar el último
  // producto), quedarse ahí no tendría sentido.
  React.useEffect(() => {
    if (isEmpty) setStep(1);
  }, [isEmpty]);

  /**
   * Mismo desglose que la factura: productos de terceros y domicilio. Lo que el
   * comprador ve antes de pagar es idéntico a lo que le llega facturado.
   */
  const conceptos = buyerInvoiceConcepts(quote?.productsSubtotal ?? 0, quote?.total ?? 0, quote?.storeDelivery ?? null);
  const domicilioComercio = conceptos.storeDelivery;
  const totalsBreakdown = quoteError ? (
    // No es culpa del comprador ni algo que él pueda corregir, así que se usa el
    // aviso ámbar y no el rojo de error.
    <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-2xl p-4">
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
      <p className="text-xs text-amber-900 leading-relaxed">{quoteError}</p>
    </div>
  ) : isQuoting || !quote ? (
    <div className="space-y-2.5 animate-pulse">
      <div className="flex justify-between text-mm-txs text-sm">
        <span>Calculando el total de tu pedido...</span>
      </div>
      <div className="h-2 bg-mm-crd/60 rounded-full w-3/4" />
      <div className="h-2 bg-mm-crd/60 rounded-full w-1/2" />
    </div>
  ) : (
    <div className="space-y-2.5">
      {/* Los dos conceptos de la factura: lo del tendero y todo lo de MercaMesa. */}
      <div className="flex justify-between text-mm-txs text-sm">
        <span>Productos de terceros</span>
        <span className="font-bold">{formatCOP(conceptos.thirdPartyProducts)}</span>
      </div>
      {/* Con domiciliario propio del comercio, «Domicilio» es solo lo de
          MercaMesa y el del comercio va aparte. Cobrado por fuera, no suma al
          total: lo paga al recibir. */}
      <div className="flex justify-between text-mm-txs text-sm">
        <span>
          {domicilioComercio ? 'Gastos administrativos' : 'Domicilio'}
          {!domicilioComercio && quote?.deliveryEtaMinutes && (
            <span className="block text-xs text-mm-txw">
              Llega en {etaLabel(quote.deliveryEtaMinutes)} desde que sale del comercio
            </span>
          )}
        </span>
        <span className="font-bold">{formatCOP(conceptos.delivery)}</span>
      </div>
      {domicilioComercio && (
        <div className="flex justify-between gap-3 text-mm-txs text-sm">
          <span>
            {OWN_DELIVERY_LABEL}
            {domicilioComercio.payOnDelivery > 0 && (
              <span className="block text-xs text-mm-txw">{PAY_ON_DELIVERY_LABEL}, no va en este pago</span>
            )}
          </span>
          <span className="font-bold whitespace-nowrap">{storeDeliveryFeeLabel(domicilioComercio.fee)}</span>
        </div>
      )}
      {/* Solo para quien tiene saldo: al resto no le aporta nada verlo. */}
      {creditBalance > 0 && (
        <label className="flex items-center justify-between gap-3 text-sm text-mm-txs cursor-pointer">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={useCredit}
              onChange={(e) => setUseCredit(e.target.checked)}
              className="w-4 h-4 accent-mm-g"
            />
            Usar mi saldo a favor ({formatCOP(creditBalance)})
          </span>
          {useCredit && <span className="font-bold text-ok">−{formatCOP(creditToApply)}</span>}
        </label>
      )}
      <div className="pt-3 border-t border-mm-crd/50 flex justify-between items-center">
        <span className="font-bold text-mm-g">Total a pagar</span>
        <span className="text-2xl font-bold text-mm-g">{formatCOP(totalToPay)}</span>
      </div>
      {creditToApply > 0 && totalToPay === 0 && (
        <p className="text-xs text-mm-txw">Tu saldo cubre todo el pedido: no tendrás que pagar nada más.</p>
      )}
      {domicilioComercio && (
        <p className="text-xs text-mm-txw">
          Este comercio entrega con su propio domiciliario.
          {domicilioComercio.payOnDelivery > 0 &&
            ` Al recibir le pagas ${formatCOP(domicilioComercio.payOnDelivery)} del domicilio.`}
        </p>
      )}
    </div>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="cart-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-mm-g/40 backdrop-blur-sm z-[200]"
        />
      )}
      {isOpen && (
        <motion.div
          key="cart-panel"
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className="fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl z-[210] flex flex-col"
        >
          {/* Header */}
          <div className="p-6 pb-4 border-b border-mm-gbg">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-display text-mm-g flex items-center gap-2">
                <ShoppingCart className="w-6 h-6" /> Tu Canasta
              </h2>
              <button
                onClick={onClose}
                className="p-2 hover:bg-mm-gbg rounded-full transition-colors text-mm-txs"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Indicador de pasos */}
            {!isEmpty && (
              <div className="flex items-center gap-2 mt-4">
                {STEPS.map((s, idx) => {
                  const isActive = step === s.id;
                  const isDone = step > s.id;
                  // Solo se puede retroceder: avanzar es responsabilidad del pie,
                  // que valida antes de dejar continuar.
                  const canNavigate = isDone;
                  return (
                    <React.Fragment key={s.id}>
                      <button
                        type="button"
                        onClick={() => canNavigate && setStep(s.id)}
                        disabled={!canNavigate && !isActive}
                        className={cn(
                          "flex items-center gap-1.5 text-xs font-bold transition-colors",
                          isActive
                            ? "text-mm-g"
                            : isDone
                              ? "text-mm-txs hover:text-mm-g cursor-pointer"
                              : "text-mm-txw",
                          !canNavigate && !isActive && "cursor-default",
                        )}
                      >
                        <span
                          className={cn(
                            "w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black",
                            isActive
                              ? "bg-mm-g text-white"
                              : isDone
                                ? "bg-mm-gbg text-mm-g border border-mm-g/30"
                                : "bg-mm-gbg text-mm-txw",
                          )}
                        >
                          {s.id}
                        </span>
                        {s.label}
                      </button>
                      {idx < STEPS.length - 1 && (
                        <span className="flex-grow h-px bg-mm-crd/60" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cuerpo */}
          <div className="flex-grow overflow-y-auto p-6">
            {isEmpty ? (
              <div className="h-full flex flex-col items-center justify-center gap-6">
                <div className="flex flex-col items-center text-mm-txw opacity-60">
                  <ShoppingBag className="w-16 h-16 mb-4" />
                  <p className="font-medium text-lg">Tu canasta está vacía</p>
                </div>
                {/* Un pedido sin pagar se retoma desde «Mis órdenes». */}
                {hasPendingPayment && (
                  <div className="w-full rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-sm text-amber-900">
                    <p className="font-medium">Tienes un pedido pendiente de pago.</p>
                    <Link
                      href="/orders"
                      onClick={onClose}
                      className="mt-2 inline-block font-semibold text-mm-g underline"
                    >
                      Ir a Mis órdenes para pagarlo
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <AnimatePresence mode="wait">
                {step === 1 ? (
                  <motion.div
                    key="step-products"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="space-y-6"
                  >
                    {/* La canasta no se vacía al ir a la pasarela. Si el
                        comprador ya pagó y la aprobación no ha llegado, esto
                        evita que pague otra vez. */}
                    {hasPendingPayment && (
                      <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-2xl p-4">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                        <p className="text-xs text-amber-900 leading-relaxed">
                          <span className="font-bold">Tienes un pedido pendiente de pago.</span>{" "}
                          Si ya pagaste, espera la confirmación antes de pagar otra vez. Si
                          quieres cambiarlo, ajusta tu canasta y confirma de nuevo.{" "}
                          <Link
                            href="/orders"
                            onClick={onClose}
                            className="font-semibold text-mm-g underline"
                          >
                            Ver Mis órdenes
                          </Link>
                        </p>
                      </div>
                    )}

                    {/* Varias tiendas de la misma plaza: un solo pedido. Se
                        dice acá porque es lo primero que se pregunta quien
                        mezcla tiendas: si paga un domicilio o varios. */}
                    {cartByStore.length > 1 && (
                      <div className="flex items-start gap-2.5 bg-mm-gbg/40 border border-mm-crd/40 rounded-2xl p-4">
                        <ShoppingBag className="w-4 h-4 shrink-0 mt-0.5 text-mm-g" />
                        <p className="text-xs text-mm-txs leading-relaxed">
                          <span className="font-bold text-mm-g">
                            Tu pedido tiene productos de {cartByStore.length} comercios.
                          </span>{" "}
                          Se arma en la plaza y te llega en una sola entrega: pagas
                          un solo domicilio.
                        </p>
                      </div>
                    )}

                    {/* Va en un bloque aparte con las tiendas y no como otro hijo
                        del `space-y-6`: ese espaciado pone su propio margen y
                        cualquier ajuste acá terminaba montando el botón sobre
                        la tarjeta. */}
                    <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-mm-txw">
                        {cart.length === 1
                          ? "1 producto"
                          : `${cart.length} productos`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(true)}
                        className="flex items-center gap-1.5 text-xs font-bold text-mm-txw hover:text-r transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Vaciar canasta
                      </button>
                    </div>

                    {/* Agrupado por tienda */}
                    <div className="space-y-6">
                    {cartByStore.map((group, groupIdx) => (
                      <div
                        key={group.store.id || groupIdx}
                        className="bg-white border border-mm-crd/40 rounded-2xl p-4 space-y-4 shadow-sm"
                      >
                        {/* Store Header */}
                        <div className="flex items-center justify-between pb-3 border-b border-mm-gbg">
                          <div className="flex items-center gap-2">
                            <span className="text-xl">
                              {group.store.emoji || "🏪"}
                            </span>
                            <h3 className="font-bold text-mm-g text-base leading-tight">
                              {group.store.name}
                            </h3>
                          </div>
                          {/* Lo que suma esta tienda: con varias en la canasta
                              el subtotal del pie ya no dice cuánto es de cada una. */}
                          <span className="text-sm font-bold text-mm-txs whitespace-nowrap">
                            {formatCOP(
                              group.items.reduce(
                                (acc, i) => acc + getPrice(i) * i.qty,
                                0,
                              ),
                            )}
                          </span>
                        </div>

                        {/* Store Products */}
                        {group.items.map((item, itemIdx) => (
                          <div
                            key={item.id || itemIdx}
                            className="flex flex-col border-b border-mm-gbg/50 pb-3 last:border-0 last:pb-0"
                          >
                            <div className="flex gap-4 items-center">
                              <div className="w-16 h-16 bg-mm-gbg rounded-xl flex items-center justify-center text-2xl shrink-0 overflow-hidden border border-mm-crd/30 relative">
                                {item.image ? (
                                  <img
                                    src={item.image}
                                    alt={item.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  item.emoji
                                )}
                              </div>
                              <div className="flex-grow min-w-0">
                                <div className="flex items-start justify-between gap-1">
                                  <p className="font-bold text-mm-g text-sm leading-tight truncate">
                                    {item.name}
                                  </p>
                                </div>

                                {/* Unidad de medida */}
                                <p className="text-[11px] text-mm-txw font-medium mt-0.5">
                                  Unidad:{" "}
                                  <span className="font-bold text-mm-txs">
                                    {item.unit || "und"}
                                  </span>
                                </p>

                                {/* La cantidad mínima del producto: el contador no baja de ahí. */}
                                {(item.minQty ?? 1) > 1 && (
                                  <p className="font-mono text-[10px] font-bold text-tinta mt-0.5">
                                    Mínimo {item.minQty} {item.unit || "und"}
                                  </p>
                                )}
                                {isBelowProductMinimum(item.id) && (
                                  <div className="flex items-center gap-1.5 text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded-lg mt-1">
                                    <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                                    <span>
                                      Este producto se vende desde {item.minQty} {item.unit || "und"}. Sube la cantidad o quítalo.
                                    </span>
                                  </div>
                                )}

                                {/* El máximo por pedido de la oferta: el contador no lo pasa. */}
                                {item.offerMaxQty != null && !item.offerExpired && (
                                  <p className="text-[10px] font-bold text-arcilla-oscura mt-0.5">
                                    {offerLimitLabel(item.offerMaxQty, item.unit || "und")} en esta oferta
                                  </p>
                                )}

                                {/* Alerta de oferta expirada */}
                                {item.offerExpired && (
                                  <div className="flex items-center gap-1.5 text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded-lg mt-1">
                                    <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                                    <span>
                                      La oferta venció. Se aplicó el precio
                                      regular.
                                    </span>
                                  </div>
                                )}

                                <div className="flex items-end justify-between gap-2 mt-2">
                                  {/* Con oferta: porcentaje, precio de lista
                                      tachado y lo que se ahorra, igual que en
                                      la tarjeta del producto. */}
                                  <CartItemPrice
                                    price={getPrice(item)}
                                    unit={item.unit || "und"}
                                    listPrice={savingsByItem.get(item.id)?.listPrice}
                                    savings={savingsByItem.get(item.id)?.savings}
                                  />

                                  {/* Control de cantidad. Bajar de su mínimo (1 si
                                      no tiene) no quita el producto de una: pide
                                      confirmación. */}
                                  <QuantityStepper
                                    size="sm"
                                    qty={item.qty}
                                    min={Math.min(item.minQty ?? 1, item.qty)}
                                    max={maxQtyFor(item.stock, item.offerMaxQty)}
                                    onChange={(next) =>
                                      updateCartQty(item.id, next)
                                    }
                                    onBelowMin={() => setDeletingItem(item)}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Especificaciones / Indicaciones Especiales por Producto */}
                            <div className="mt-2.5 flex flex-col gap-1 pl-2 border-l-2 border-mm-crd/40">
                              <label className="text-[10px] text-mm-txw uppercase tracking-wider font-bold">
                                Indicación especial (ej: más verde, más
                                maduro...)
                              </label>
                              <input
                                type="text"
                                value={item.notes || ""}
                                onChange={(e) =>
                                  updateCartItemNotes(item.id, e.target.value)
                                }
                                placeholder="Ej: tomates medianamente verdes..."
                                className="w-full px-3 py-1.5 rounded-xl border border-mm-crd/40 bg-mm-gbg/15 text-xs text-mm-g focus:border-mm-g outline-none transition-all placeholder:text-mm-txw/60"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                    </div>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="step-checkout"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="space-y-6"
                  >
                    <DeliveryAddressSelector
                      selectedAddressId={selectedAddressId}
                      onSelect={setSelectedAddressId}
                      onReadyChange={setAddressReady}
                    />

                    {CARD_TOKENIZATION_ENABLED &&
                      savedPaymentMethods.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-sm font-bold text-mm-g">
                            Medio de pago
                          </h3>
                          <label className="flex items-center gap-2 text-sm text-mm-txs cursor-pointer">
                            <input
                              type="radio"
                              name="payment-choice"
                              checked={paymentChoice === "saved"}
                              onChange={() => setPaymentChoice("saved")}
                            />
                            Pagar con tarjeta guardada
                          </label>
                          {paymentChoice === "saved" &&
                            savedPaymentMethods.length > 1 && (
                              <select
                                value={selectedPaymentMethodId || ""}
                                onChange={(e) =>
                                  setSelectedPaymentMethodId(e.target.value)
                                }
                                className="w-full ml-6 px-3 py-2 rounded-xl border border-mm-crd bg-white text-sm text-mm-g outline-none"
                              >
                                {savedPaymentMethods.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          <label className="flex items-center gap-2 text-sm text-mm-txs cursor-pointer">
                            <input
                              type="radio"
                              name="payment-choice"
                              checked={paymentChoice === "new"}
                              onChange={() => setPaymentChoice("new")}
                            />
                            Pagar con tarjeta nueva
                          </label>
                        </div>
                      )}

                    {CARD_TOKENIZATION_ENABLED && paymentChoice === "new" && (
                      <label className="flex items-center gap-2 text-sm text-mm-txs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveCard}
                          onChange={(e) => setSaveCard(e.target.checked)}
                        />
                        Guardar esta tarjeta para futuros pagos
                      </label>
                    )}

                    {/* El ahorro, antes del desglose: es la respuesta a "¿me
                        están haciendo el descuento?", y llega antes que el
                        total para que el total no se lea como una sorpresa. */}
                    {quote && (
                      <DiscountSummary
                        lines={savings.lines}
                        discountTotal={quote.discountTotal}
                      />
                    )}

                    {/* Resumen */}
                    <div className="bg-mm-gbg/40 rounded-2xl p-4 border border-mm-crd/40">
                      {totalsBreakdown}
                    </div>

                    {/* Advertencia antes de pagar (antes era un ConfirmModal aparte) */}
                    <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-2xl p-4">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <div className="text-xs text-amber-900 leading-relaxed">
                        <p className="font-bold mb-1">¡Ojo pues!</p>
                        <p>
                          Antes de finalizar y pagar, verifica los detalles de
                          tu pedido. Revisa los productos y las cantidades para
                          confirmar que todo esté correcto y completo. Ten en
                          cuenta que, una vez finalizado el pago, no será
                          posible agregar más productos a esta orden.
                        </p>
                      </div>
                    </div>

                    {/* Aviso de seguridad. En gris y no en ámbar a propósito:
                        dos alertas del mismo color compiten entre sí y esta no
                        avisa de un problema. El detalle va plegado — entero son
                        ~180 palabras justo encima del botón de pagar. */}
                    <div className="flex items-start gap-2.5 bg-mm-gbg/40 border border-mm-crd/40 rounded-2xl p-4">
                      <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-mm-g" />
                      <div className="text-xs text-mm-txs leading-relaxed space-y-2">
                        <p className="font-bold text-mm-g">{SECURITY_NOTICE_TITLE}</p>
                        <p>{SECURITY_NOTICE_SUMMARY}</p>
                        <Disclosure label="Ver recomendaciones de seguridad">
                          <div className="space-y-2 pt-2">
                            {SECURITY_NOTICE_DETAILS.map((parrafo) => (
                              <p key={parrafo}>{parrafo}</p>
                            ))}
                          </div>
                        </Disclosure>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </div>

          {/* Pie */}
          {!isEmpty && (
            <div className="p-6 bg-mm-gbg/50 border-t border-mm-crd/30">
              {errorMessage && (
                <div className="mb-4 p-3 bg-rl rounded-xl text-r text-sm font-medium">
                  {errorMessage}
                </div>
              )}

              {step === 1 ? (
                <>
                  {/* El ahorro se dice acá, antes de pedir la dirección: en el
                      paso 2 solo aparece cuando llega la cotización. */}
                  {savings.total > 0 && (
                    <p className="flex items-center gap-1.5 mb-2 text-xs font-bold text-ok">
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      {CART_SAVINGS_LABEL(formatCOP(savings.total))}
                    </p>
                  )}
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-sm text-mm-txs">
                      Subtotal <span className="text-mm-txw">(sin envío)</span>
                    </span>
                    <span className="flex items-baseline gap-2">
                      {savings.total > 0 && (
                        <span className="text-xs font-bold text-mm-txw line-through decoration-r">
                          {formatCOP(subtotal + savings.total)}
                        </span>
                      )}
                      <span className="text-xl font-bold text-mm-g">
                        {formatCOP(subtotal)}
                      </span>
                    </span>
                  </div>
                  <Button
                    onClick={() => setStep(2)}
                    // El mínimo se avisa acá y no al pagar: no depende del
                    // domicilio, así que no hay razón para pedir la dirección
                    // primero y rechazar el pedido al final.
                    disabled={belowMinimum !== null || productShortfalls.length > 0}
                    className="w-full py-4 text-lg"
                  >
                    Continuar
                  </Button>
                  {productShortfalls.length > 0 && (
                    <p className="text-[11px] text-amber-800 text-center mt-2">
                      {productMinimumMessage(productShortfalls)}
                    </p>
                  )}
                  {minPrice !== null && belowMinimum && (
                    <p className="text-[11px] text-amber-800 text-center mt-2">
                      {mensajeMinimo(belowMinimum, minPrice)}
                    </p>
                  )}
                </>
              ) : (
                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setStep(1)}
                    disabled={isPlacingOrder}
                    className="px-5 py-4 flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" /> Volver
                  </Button>
                  <Button
                    onClick={() => handlePlaceOrder(onClose)}
                    loading={isPlacingOrder}
                    // Sin cotización no hay un total que cobrar, así que no se
                    // puede pagar.
                    disabled={!selectedAddressId || !addressReady || !canPlaceOrder}
                    className="flex-grow py-4 text-lg"
                  >
                    {creditToApply > 0 && totalToPay === 0 ? 'Confirmar pedido' : 'Confirmar y pagar'}
                  </Button>
                </div>
              )}

              {step === 2 && !selectedAddressId && (
                <p className="text-[11px] text-mm-txw text-center mt-2">
                  Selecciona una dirección de entrega para continuar.
                </p>
              )}
            </div>
          )}
        </motion.div>
      )}

      {/* ConfirmModal para eliminar producto de canasta */}
      <ConfirmModal
        key="confirm-delete-item"
        isOpen={deletingItem !== null}
        onClose={() => setDeletingItem(null)}
        onConfirm={() => {
          if (deletingItem) {
            updateCartQty(deletingItem.id, 0);
            setDeletingItem(null);
          }
        }}
        title="¿Retirar producto de tu canasta?"
        message={`¿Estás seguro de que deseas retirar "${deletingItem?.name}" de tu canasta?`}
        confirmText="Sí, eliminar"
        cancelText="Cancelar"
        variant="danger"
      />

      {/* Solo borra lo que está en la canasta: los productos de un pedido
          pendiente de pago son de ese pedido y no se tocan. */}
      <ConfirmModal
        key="confirm-clear-cart"
        isOpen={confirmingClear}
        onClose={() => setConfirmingClear(false)}
        onConfirm={() => {
          clearCart();
          setConfirmingClear(false);
        }}
        title="¿Vaciar tu canasta?"
        message={
          cart.length === 1
            ? "Se quitará el producto que tienes en la canasta."
            : `Se quitarán los ${cart.length} productos que tienes en la canasta.`
        }
        confirmText="Sí, vaciar"
        cancelText="Cancelar"
        variant="danger"
      />
    </AnimatePresence>
  );
}
