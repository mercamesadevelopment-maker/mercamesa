import React, { useState, useEffect } from 'react';
import { ImageIcon } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-fields';
import { Database } from '../../../../types/database_generated';
import {
  WeeklyHoursEditor,
  createDefaultBusinessHours,
  type BusinessHours,
  type HolidayHours,
} from '@/components/ui/business-hours/business-hours-editor';
import { uploadImageDirect } from '@/lib/supabase/client-upload';
import { StoreContactFields } from '@/features/stores/components/StoreContactFields';
import { StoreSalesTypeFields } from '@/features/stores/components/StoreSalesTypeFields';
import { StorePickupFields, type StorePickupValues } from '@/features/stores/components/StorePickupFields';
import {
  EMPTY_OWN_DELIVERY,
  StoreOwnDeliveryFields,
  ownDeliveryFrom,
  ownDeliveryPayload,
  type StoreOwnDeliveryValues,
} from '@/features/stores/components/StoreOwnDeliveryFields';
import { deliveryCityOf } from '@/lib/delivery/own-delivery';
import {
  EMPTY_STORE_MINIMUM,
  StoreMinimumOrderFields,
  storeMinimumFrom,
  storeMinimumPayload,
  type StoreMinimumValues,
} from '@/features/stores/components/StoreMinimumOrderFields';
import { useMercaMesaMinimum } from '@/features/stores/hooks/use-mercamesa-minimum';
import {
  EMPTY_STORE_IDENTIFICATION,
  StoreIdentificationFields,
  storeIdentificationError,
  storeIdentificationFrom,
  type StoreIdentificationValues,
} from '@/features/stores/components/StoreIdentificationFields';
import { useIdentificationTypes } from '@/features/auth/hooks/use-identification-types';
import { MultiSelect } from '@/components/ui/multi-select';
import { validateStoreFields, STORE_DESCRIPTION_MAX_LENGTH } from '@/lib/stores/validate-store';
import { storeImageError } from '@/lib/stores/store-image';
import { normalizeStoreSlug } from '@/lib/stores/store-slug';

type Store = Database['public']['Tables']['stores']['Row'] & {
  coverSignedUrl?: string | null;
  logoSignedUrl?: string | null;
};
type Marketplace = Database['public']['Tables']['marketplaces']['Row'];
type StoreCategory = Database['public']['Tables']['store_categories']['Row'];

interface StoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string | null, data: Record<string, unknown>) => Promise<void>;
  initialData: Store | null;
}

export function StoreModal({ isOpen, onClose, onSave, initialData }: StoreModalProps) {
  const [loading, setLoading] = useState(false);
  const [marketplaces, setMarketplaces] = useState<Marketplace[]>([]);
  const [storeCategories, setStoreCategories] = useState<StoreCategory[]>([]);
  const [formData, setFormData] = useState({
    name: '', slug: '', marketplace_id: '', description: '', local_address: '',
    contact_name: '', contact_email: '', phone: '', whatsapp: '', is_active: true,
  });
  // Aparte de `formData`, que es todo cadenas: las categorías son varias y el
  // tipo de venta son dos banderas.
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [salesType, setSalesType] = useState({ is_wholesale: false, is_retail: true });
  // Aparte porque las coordenadas son números en la base pero texto en el
  // formulario, igual que en el modal de plazas.
  const [pickup, setPickup] = useState<StorePickupValues>({
    address: '', city: '', department: '', latitude: '', longitude: '',
  });
  const [businessHours, setBusinessHours] = useState<BusinessHours>(createDefaultBusinessHours());
  // null: los festivos atiende como el día de la semana.
  const [holidayHours, setHolidayHours] = useState<HolidayHours>(null);
  // Domiciliario propio: valor del domicilio y quién lo cobra.
  const [ownDelivery, setOwnDelivery] = useState<StoreOwnDeliveryValues>(EMPTY_OWN_DELIVERY);
  // Pedido mínimo propio; vacío usa el de MercaMesa.
  const [minimum, setMinimum] = useState<StoreMinimumValues>(EMPTY_STORE_MINIMUM);
  const mercaMesaMinimum = useMercaMesaMinimum();
  // NIT o cédula de la tienda; el tendero también la edita desde su perfil.
  const [identification, setIdentification] = useState<StoreIdentificationValues>(EMPTY_STORE_IDENTIFICATION);
  const [identificationError, setIdentificationError] = useState<string | null>(null);
  const { allIdentificationTypes } = useIdentificationTypes();
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  // La portada: la misma que sube el tendero en su perfil y la que encabeza la página de la tienda.
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  // Errores de formato (nombre/descripción/correo) que no dependen del servidor;
  // se revisan antes de enviar, para no gastar un viaje a la API en algo que ya
  // se sabe que va a fallar.
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/marketplaces')
      .then(res => res.json())
      .then(data => { if (data.data) setMarketplaces(data.data); });

    fetch('/api/store-categories')
      .then(res => res.json())
      .then(data => { if (data.data) setStoreCategories(data.data); });
  }, []);

  useEffect(() => {
    setEmailError(null);
    if (initialData) {
      setFormData({
        name: initialData.name || '', slug: initialData.slug || '',
        marketplace_id: initialData.marketplace_id || '',
        description: initialData.description || '',
        local_address: initialData.local_address || '',
        contact_name: initialData.contact_name || '',
        contact_email: initialData.contact_email || '',
        phone: initialData.phone || '',
        whatsapp: initialData.whatsapp || '',
        is_active: initialData.is_active,
      });
      setCategoryIds(
        ((initialData as any).categories ?? []).map((c: { id: string }) => c.id)
      );
      setSalesType({
        is_wholesale: Boolean((initialData as any).is_wholesale),
        is_retail: Boolean((initialData as any).is_retail),
      });
      const initialHours = (initialData as any).business_hours;
      setBusinessHours(
        Array.isArray(initialHours) && initialHours.length === 7
          ? initialHours
          : createDefaultBusinessHours()
      );
      setHolidayHours(((initialData as any).holiday_hours as HolidayHours) ?? null);
      setOwnDelivery(ownDeliveryFrom(initialData as unknown as Record<string, unknown>));
      setMinimum(storeMinimumFrom(initialData as unknown as Record<string, unknown>));
      setPickup({
        address: (initialData as any).address || '',
        city: (initialData as any).city || '',
        department: (initialData as any).department || '',
        latitude: (initialData as any).latitude?.toString() || '',
        longitude: (initialData as any).longitude?.toString() || '',
      });
      setIdentification(storeIdentificationFrom(initialData as unknown as Record<string, unknown>));
      setLogoPreview(initialData.logoSignedUrl || null);
      setCoverPreview(initialData.coverSignedUrl || null);
    } else {
      setFormData({
        name: '', slug: '',
        marketplace_id: marketplaces.length > 0 ? marketplaces[0].id : '',
        description: '', local_address: '', contact_name: '', contact_email: '',
        phone: '', whatsapp: '', is_active: true,
      });
      setCategoryIds([]);
      setSalesType({ is_wholesale: false, is_retail: true });
      setBusinessHours(createDefaultBusinessHours());
      setHolidayHours(null);
      setOwnDelivery(EMPTY_OWN_DELIVERY);
      setMinimum(EMPTY_STORE_MINIMUM);
      setPickup({ address: '', city: '', department: '', latitude: '', longitude: '' });
      setIdentification(EMPTY_STORE_IDENTIFICATION);
      setLogoPreview(null);
      setCoverPreview(null);
    }
    setLogoFile(null);
    setCoverFile(null);
    setImageError(null);
  }, [initialData, marketplaces]);

  useEffect(() => {
    if (!initialData && formData.name) {
      setFormData(prev => ({
        ...prev,
        // Sin tildes: «Curcubitáceas» da «curcubitaceas», no «curcubit-ceas».
        slug: normalizeStoreSlug(formData.name),
      }));
    }
  }, [formData.name, initialData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target as HTMLInputElement;
    if (name === 'contact_email') setEmailError(null);
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const plazaElegida = marketplaces.find((m) => m.id === formData.marketplace_id) ?? null;

  const pickImage = (kind: 'logo' | 'cover') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const invalida = storeImageError(file);
    setImageError(invalida);
    if (invalida) return;
    const preview = URL.createObjectURL(file);
    if (kind === 'logo') {
      setLogoFile(file);
      setLogoPreview(preview);
    } else {
      setCoverFile(file);
      setCoverPreview(preview);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setFormError(null);
    setIdentificationError(null);

    const idError = storeIdentificationError(identification, allIdentificationTypes);
    if (idError) {
      setIdentificationError(idError);
      return;
    }

    // Correo malformado o descripción demasiado larga: se avisa acá, antes de
    // subir el logo o llamar a la API, que igual las rechazaría.
    const fieldsError = validateStoreFields({
      name: formData.name,
      description: formData.description,
      contactEmail: formData.contact_email,
    });
    if (fieldsError) {
      setFormError(fieldsError);
      return;
    }

    // La API lo rechaza igual, pero avisar acá ahorra el viaje y deja el aviso
    // al lado del mapa, que es donde se arregla. Los DOS sentidos: un punto sin
    // dirección también es media dirección.
    const conDireccion = pickup.address.trim().length > 0;
    const conPunto = Boolean(pickup.latitude && pickup.longitude);
    if (conDireccion !== conPunto) {
      setFormError(
        conDireccion
          ? 'Marca el punto en el mapa para poder guardar la dirección de recogida.'
          : 'Falta la dirección del punto que marcaste. Búscala o escríbela para poder guardar.'
      );
      return;
    }

    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        ...formData,
        business_hours: businessHours,
        holiday_hours: holidayHours,
        category_ids: categoryIds,
        ...salesType,
        ...pickup,
        ...identification,
        ...ownDeliveryPayload(ownDelivery),
        ...storeMinimumPayload(minimum),
      };

      // Una tienda nueva todavía no tiene id: se inventa uno para la carpeta de
      // sus imágenes, el mismo para el logo y la portada, y se manda al crearla.
      const id = initialData?.id || crypto.randomUUID();
      if (logoFile) {
        const path = `imgs/${id}/logo-${Date.now()}.${logoFile.name.split('.').pop()}`;
        await uploadImageDirect('stores', path, logoFile);
        payload.id = id;
        payload.logo_url = path;
      }
      if (coverFile) {
        const path = `imgs/${id}/cover-${Date.now()}.${coverFile.name.split('.').pop()}`;
        await uploadImageDirect('stores', path, coverFile);
        payload.id = id;
        payload.cover_image_url = path;
      }

      await onSave(initialData?.id || null, payload);
      onClose();
    } catch (err: any) {
      console.error(err);
      const errMsg = err.message || '';
      if (errMsg.includes('correo de contacto ya está registrado') || errMsg.includes('Correo de Contacto ya está registrado')) {
        setEmailError(errMsg);
      } else {
        alert(errMsg || 'Error al guardar el comercio');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={initialData ? 'Editar Comercio' : 'Nuevo Comercio'}>
      <form onSubmit={handleSubmit} className="p-6 space-y-6">

        {/* Logo y portada */}
        {imageError && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{imageError}</div>}
        <div className="flex flex-wrap gap-6">
        <div className="space-y-3">
          <label className="text-sm font-medium text-mm-txs ml-1">Logo del Comercio</label>
          <div className="flex gap-4 items-center">
            <div className="w-24 h-24 bg-mm-gbg rounded-2xl flex items-center justify-center shrink-0 overflow-hidden border-2 border-dashed border-mm-crd relative">
              {logoPreview
                ? <img src={logoPreview} alt="Preview" className="w-full h-full object-cover" />
                : <div className="flex flex-col items-center gap-1">
                  <ImageIcon className="w-6 h-6 text-mm-txw" />
                  <span className="text-[10px] text-mm-txw font-bold uppercase">Subir</span>
                </div>
              }
              <input type="file" accept="image/*" onChange={pickImage('logo')} className="absolute inset-0 opacity-0 cursor-pointer" />
            </div>
            <p className="text-xs text-mm-txw max-w-[200px]">Sube un logo cuadrado (1:1). Máximo 50 MB.</p>
          </div>
        </div>

        <div className="space-y-3 flex-grow">
          <label className="text-sm font-medium text-mm-txs ml-1">Portada</label>
          <div className="flex gap-4 items-center">
            <div className="h-24 w-48 bg-mm-gbg rounded-2xl flex items-center justify-center shrink-0 overflow-hidden border-2 border-dashed border-mm-crd relative">
              {coverPreview
                ? <img src={coverPreview} alt="Portada" className="w-full h-full object-cover" />
                : <div className="flex flex-col items-center gap-1">
                  <ImageIcon className="w-6 h-6 text-mm-txw" />
                  <span className="text-[10px] text-mm-txw font-bold uppercase">Subir</span>
                </div>
              }
              <input type="file" accept="image/*" onChange={pickImage('cover')} aria-label="Subir portada" className="absolute inset-0 opacity-0 cursor-pointer" />
            </div>
            <p className="text-xs text-mm-txw max-w-[200px]">Encabeza la página del comercio. Horizontal (3:1). Máximo 50 MB.</p>
          </div>
        </div>
        </div>

        {/* Nombre + Slug */}
        <div className="grid sm:grid-cols-2 gap-4">
          <Input label="Nombre del Comercio" name="name" value={formData.name} onChange={handleChange} required placeholder="Ej: Frutas y Verduras Don Pepe" />
          <Input
            label="Identificador"
            name="slug"
            value={formData.slug}
            onChange={handleChange}
            // Es la URL del comercio: al salir del campo queda como se va a guardar.
            onBlur={() => setFormData((prev) => ({ ...prev, slug: normalizeStoreSlug(prev.slug) }))}
            required
            placeholder="ej-frutas-don-pepe"
          />
        </div>

        <StoreIdentificationFields
          values={identification}
          onChange={(v) => {
            setIdentification(v);
            setIdentificationError(null);
          }}
          types={allIdentificationTypes}
          error={identificationError}
        />

        {/* Marketplace + Categoría */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-mm-txs ml-1">Plaza (Marketplace)</label>
            <select name="marketplace_id" value={formData.marketplace_id} onChange={handleChange} required
              className="px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm">
              <option value="">Selecciona una plaza</option>
              {marketplaces.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>

          <MultiSelect
            label="Categorías del Comercio"
            placeholder="Sin categoría"
            options={storeCategories.map(c => ({ value: c.id, label: c.name }))}
            value={categoryIds}
            onChange={setCategoryIds}
          />
        </div>

        <StoreSalesTypeFields
          values={salesType}
          onChange={(field, value) => setSalesType(prev => ({ ...prev, [field]: value }))}
        />

        {/* Descripción */}
        <div className="flex flex-col gap-1">
          <Input
            label="Descripción"
            name="description"
            value={formData.description}
            onChange={handleChange}
            placeholder="Breve descripción del comercio"
            maxLength={STORE_DESCRIPTION_MAX_LENGTH}
          />
          <span className="text-[10px] text-mm-txw ml-1">
            {formData.description.length}/{STORE_DESCRIPTION_MAX_LENGTH}
          </span>
        </div>

        {/* El local dentro de la plaza: va en la indicación de recogida de Picap. */}
        <div className="flex flex-col gap-1">
          <Input
            label="Ubicación dentro de la plaza"
            name="local_address"
            value={formData.local_address}
            onChange={handleChange}
            placeholder="Ej: Local 234, pasillo 3"
          />
          <span className="text-[10px] text-mm-txw ml-1">
            Se le envía al domiciliario para que encuentre el comercio. No la pongas en la descripción.
          </span>
        </div>

        {/* Horario de atención */}
        <WeeklyHoursEditor
          value={businessHours}
          onChange={setBusinessHours}
          holiday={holidayHours}
          onHolidayChange={setHolidayHours}
        />

        {/* Dónde recoge el mensajero: la bahía de la plaza o la dirección propia. */}
        <StorePickupFields
          key={initialData?.id ?? 'nueva'}
          values={pickup}
          onChange={setPickup}
          marketplaceName={plazaElegida?.name ?? null}
          marketplaceHasAddress={plazaElegida ? Boolean(plazaElegida.address?.trim()) : undefined}
        />

        {/* Domiciliario propio: el comercio entrega y MercaMesa no pide Pibox. */}
        <StoreOwnDeliveryFields
          values={ownDelivery}
          onChange={setOwnDelivery}
          deliveryCity={deliveryCityOf({ address: pickup.address, city: pickup.city, marketplaces: plazaElegida })}
        />

        {/* Pedido mínimo del comercio, en valor y en peso. */}
        <StoreMinimumOrderFields values={minimum} onChange={setMinimum} fallback={mercaMesaMinimum} />

        {/* Contacto, teléfono y WhatsApp: el mismo bloque que edita el tendero
            desde su panel, compartido para que no se separen con el tiempo. */}
        <StoreContactFields
          values={{
            contact_name: formData.contact_name,
            contact_email: formData.contact_email,
            phone: formData.phone,
            whatsapp: formData.whatsapp,
          }}
          onChange={(field, value) => {
            if (field === 'contact_email') setEmailError(null);
            setFormData((prev) => ({ ...prev, [field]: value }));
          }}
          emailError={emailError}
        />

        {formError && (
          <div className="text-sm text-r bg-rl px-4 py-2.5 rounded-xl">{formError}</div>
        )}

        {/* Activa */}
        <div className="flex items-center gap-2 px-1">
          <input type="checkbox" id="is_active" name="is_active" checked={formData.is_active} onChange={handleChange}
            className="w-4 h-4 rounded border-mm-crd text-mm-g focus:ring-mm-g" />
          <label htmlFor="is_active" className="text-sm font-medium text-mm-txs">Comercio Activo</label>
        </div>

        {/* Botones */}
        <div className="pt-2 flex gap-3 pb-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button type="submit" className="flex-1" loading={loading}>
            {initialData ? 'Guardar Cambios' : 'Crear Comercio'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}