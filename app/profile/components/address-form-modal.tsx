'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/form-fields';
import { deliveryInstructionsError, MAX_DELIVERY_INSTRUCTIONS, MIN_DELIVERY_INSTRUCTIONS } from '@/lib/addresses/limits';
import { MapLocationGuide } from './map-location-guide';
import { Modal } from '@/components/ui/modal/modal';
import { MapPicker, type MapPickerChange } from '@/components/ui/map-picker/MapPicker';
import type { AddressFormValues, DeliveryAddress } from '../types/address.types';

export const EMPTY_ADDRESS_FORM: AddressFormValues = {
  label: '',
  address_line: '',
  neighborhood: '',
  municipality: '',
  department: '',
  delivery_instructions: '',
  is_default: false,
  latitude: null,
  longitude: null,
};

export function addressToFormValues(addr: DeliveryAddress): AddressFormValues {
  return {
    label: addr.label ?? '',
    address_line: addr.address_line,
    neighborhood: addr.neighborhood ?? '',
    municipality: addr.municipality,
    department: addr.department,
    delivery_instructions: addr.delivery_instructions ?? '',
    is_default: addr.is_default,
    latitude: addr.latitude ?? null,
    longitude: addr.longitude ?? null,
  };
}

interface AddressFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (form: AddressFormValues) => Promise<void>;
  /** Si viene, el modal edita esa dirección; si no, crea una nueva. */
  editing?: DeliveryAddress | null;
  submitting?: boolean;
  error?: string | null;
}

/**
 * Formulario de dirección, compartido por el perfil y por el carrito.
 *
 * Vivía embebido en addresses-tab.tsx; se extrajo para que el comprador pueda
 * crear una dirección durante el checkout sin abandonar el carrito, y para que
 * el mapa y las validaciones existan una sola vez.
 */
export function AddressFormModal({
  isOpen,
  onClose,
  onSubmit,
  editing = null,
  submitting = false,
  error = null,
}: AddressFormModalProps) {
  const [form, setForm] = useState<AddressFormValues>(EMPTY_ADDRESS_FORM);

  // Recarga los valores cada vez que se abre, para no arrastrar lo tecleado
  // en una apertura anterior.
  useEffect(() => {
    if (!isOpen) return;
    setForm(editing ? addressToFormValues(editing) : EMPTY_ADDRESS_FORM);
  }, [isOpen, editing]);

  const field = (key: 'label' | 'address_line' | 'neighborhood' | 'municipality' | 'department') => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value })),
  });

  /**
   * Al escoger una sugerencia, Mapbox devuelve municipio y departamento ya
   * normalizados. Se aprovechan: ahí se acaban los "Antiqouia" y los "sabaneta"
   * en minúscula que hay hoy en la base. Siguen siendo editables.
   *
   * Cuando el punto viene de un clic o de arrastrar el pin no hay texto que
   * copiar, así que solo se actualizan las coordenadas y se respeta lo que el
   * comprador ya escribió.
   */
  const handleMapChange = (change: MapPickerChange) => {
    setForm((prev) => ({
      ...prev,
      latitude: change.latitude,
      longitude: change.longitude,
      address_line: change.addressLine || prev.address_line,
      neighborhood: change.neighborhood || prev.neighborhood,
      municipality: change.municipality || prev.municipality,
      department: change.department || prev.department,
    }));
  };

  const hasCoords = form.latitude !== null && form.longitude !== null;

  // La guía arranca abierta solo si la dirección llega sin punto: a quien edita
  // una que ya lo tiene no hace falta explicarle el mapa.
  const hasCoordsAtOpen = !!editing && editing.latitude !== null && editing.longitude !== null;

  /**
   * Los campos de texto se abren a pedido («Corregir») o solos cuando falta un
   * dato obligatorio: si el mapa no pudo leer el punto, la dirección se
   * escribe a mano. Así nunca queda un campo requerido escondido.
   */
  const [editingText, setEditingText] = useState(false);
  useEffect(() => {
    if (isOpen) setEditingText(false);
  }, [isOpen]);
  const missingText = !form.address_line.trim() || !form.municipality.trim() || !form.department.trim();
  const showAddressFields = editingText || missingText;

  const addressSummary = [form.address_line, form.neighborhood, form.municipality]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(', ');

  const instructionsLength = form.delivery_instructions.trim().length;
  const instructionsError = deliveryInstructionsError(form.delivery_instructions);

  /**
   * El botón no se desactiva cuando falta algo: apagado y sin motivo, nadie sabía
   * qué le faltaba. Al tocarlo se lleva a la persona hasta lo que falta, y el
   * aviso se quita solo cuando lo completa.
   */
  const [triedSubmit, setTriedSubmit] = useState(false);
  useEffect(() => {
    if (isOpen) setTriedSubmit(false);
  }, [isOpen, editing]);
  const mapRef = useRef<HTMLDivElement>(null);
  const instructionsRef = useRef<HTMLDivElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    if (!hasCoords) {
      mapRef.current?.scrollIntoView({ block: 'center' });
      return;
    }
    if (instructionsError) {
      instructionsRef.current?.scrollIntoView({ block: 'center' });
      instructionsRef.current?.querySelector('textarea')?.focus({ preventScroll: true });
      return;
    }
    await onSubmit(form);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      title={editing ? 'Editar Dirección' : 'Nueva Dirección'}
      maxWidth="max-w-lg"
      // `dvh` y no `vh`: en Safari móvil 90vh incluye la barra de direcciones,
      // y con un formulario tan largo los botones de guardar quedaban tapados.
      maxHeight="90dvh"
    >
      <div className="p-4 sm:p-8">
        {/* El orden es el del trabajo: primero el punto en el mapa, que es lo
            que lleva al mensajero; después cómo llegar a la puerta desde ahí.
            Los textos de la dirección los llena el mapa y quedan en segundo
            plano, corregibles. */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <MapLocationGuide defaultOpen={!hasCoordsAtOpen} />

          <div ref={mapRef}>
            <MapPicker
              latitude={form.latitude}
              longitude={form.longitude}
              onChange={handleMapChange}
              initialQuery={editing ? '' : form.address_line}
            />
          </div>

          {/* Sin punto no hay despacho posible: Pibox solo geocodifica 6
              ciudades, y todo el Área Metropolitana menos Medellín queda fuera.
              Se dice el motivo acá y no como error genérico al enviar. */}
          {!hasCoords && (
            <p className="ml-1 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Marca el punto exacto en el mapa. Sin él no podemos enviarte el pedido.
            </p>
          )}

          {/* La dirección que sacó el mapa. Se muestra resumida; se abre para
              escribirla cuando el mapa no la encontró, o si el comprador quiere
              corregirla. */}
          {hasCoords && (
            <div className="rounded-2xl border border-mm-crd bg-white p-3 sm:p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-mm-txw">
                    Dirección detectada
                  </p>
                  <p className="text-sm font-bold text-mm-g break-words">
                    {addressSummary || 'No pudimos leer la dirección de ese punto'}
                  </p>
                </div>
                {!showAddressFields && (
                  <button
                    type="button"
                    onClick={() => setEditingText(true)}
                    className="shrink-0 flex items-center gap-1 text-xs font-bold text-mm-g hover:text-mm-oro transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Corregir
                  </button>
                )}
              </div>

              {showAddressFields && (
                <div className="mt-3 space-y-3 border-t border-mm-crd/60 pt-3">
                  <Input label="Dirección" {...field('address_line')} placeholder="Ej: Calle 45 # 23-12" required />
                  <Input label="Barrio / Sector" {...field('neighborhood')} placeholder="Opcional" />
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <Input label="Municipio" {...field('municipality')} placeholder="Ej: Medellín" required />
                    <Input label="Departamento" {...field('department')} placeholder="Ej: Antioquia" required />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sin `required` ni `minLength`: el navegador frenaría el envío con su
              propio globo antes de mostrar este aviso. */}
          <div ref={instructionsRef}>
            <Textarea
              label="Indicaciones para la entrega"
              value={form.delivery_instructions}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, delivery_instructions: e.target.value }))
              }
              placeholder="Ej: Torre 2, apartamento 302. Portón verde, timbre dañado: llamar al llegar."
              rows={3}
              maxLength={MAX_DELIVERY_INSTRUCTIONS}
              aria-required
              error={triedSubmit && instructionsError ? instructionsError : undefined}
              hint={`Obligatorio, mínimo ${MIN_DELIVERY_INSTRUCTIONS} caracteres. Lo que el mapa no sabe: torre, apartamento, portón o una referencia. ${instructionsLength}/${MAX_DELIVERY_INSTRUCTIONS}`}
            />
          </div>

          <Input label="Etiqueta (ej: Casa, Trabajo)" {...field('label')} placeholder="Opcional" />

          <div className="flex items-center gap-3 p-3 sm:p-4 bg-mm-gbg/10 rounded-2xl border border-mm-crd">
            <input
              type="checkbox"
              id="is_default"
              checked={form.is_default}
              onChange={(e) => setForm((prev) => ({ ...prev, is_default: e.target.checked }))}
              className="w-5 h-5 shrink-0 rounded border-mm-crd text-mm-g focus:ring-mm-g"
            />
            <label htmlFor="is_default" className="text-sm font-bold text-mm-g cursor-pointer">
              Establecer como dirección predeterminada
            </label>
          </div>

          {error && (
            <p className="text-sm text-r font-medium bg-rl px-4 py-2 rounded-xl">{error}</p>
          )}

          {/* Apilados en móvil, con la acción principal arriba: lado a lado, "Agregar
              Dirección" no cabía en media columna y se partía en dos líneas. */}
          <div className="pt-2 sm:pt-4 flex flex-col-reverse sm:flex-row gap-3">
            <Button
              type="button"
              variant="outline"
              className="w-full sm:flex-1"
              onClick={onClose}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="w-full sm:flex-1 flex items-center justify-center gap-2 whitespace-nowrap"
              disabled={submitting}
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Guardar Cambios' : 'Agregar Dirección'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
