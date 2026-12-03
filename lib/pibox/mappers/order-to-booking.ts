import type { SupabaseClient } from '@supabase/supabase-js';
import { getPiboxDefaultPackageSizeCd, getPiboxServiceTypeId } from '../client';
import { toPiboxCityCode, toSubUnits } from '../constants';
import { splitE164 } from '@/lib/phone/phone';
import type { PiboxBookingEnvelope } from '../types';
import { packingNotesForCourier } from '@/lib/orders/consolidation';

/**
 * Error de datos faltantes previo a llamar a Pibox. Se separa de los errores
 * de la API para que las rutas puedan responder 400 (dato del negocio
 * incompleto) en vez de 502 (falló el proveedor).
 */
export class PiboxDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PiboxDataError';
  }
}

export interface BookingContext {
  storeOrderId: string;
  /** Código legible del pedido (MM-2026-001017-1): es la referencia que ve el mensajero. */
  code: string;
  subtotal: number;
  orderTotal: number;
  paymentStatus: string;
  notes: string | null;
  store: {
    name: string;
    phone: string | null;
    /** "Local 234, pasillo 3": referencia para encontrar el local en la plaza. */
    localAddress: string | null;
  };
  /**
   * Punto de recogida: la dirección propia de la tienda, o la de su plaza.
   * Lo decide `resolverOrigen`.
   */
  origin: {
    address: string;
    latitude: number | null;
    longitude: number | null;
    city: string | null;
  };
  destination: {
    addressLine: string;
    neighborhood: string | null;
    municipality: string;
    /** Cómo llegar a la puerta: piso, apartamento, punto de referencia. */
    deliveryInstructions: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  customer: {
    fullName: string;
    email: string | null;
    phone: string | null;
  };
}

/*
 * Los dos `select` de abajo repiten las columnas de `stores` en vez de compartir
 * una constante: supabase-js analiza la consulta en tiempo de COMPILACIÓN y con
 * un trozo interpolado devuelve `ParserError`, perdiendo los tipos de todo el
 * resultado. Si se agrega una columna al origen, hay que tocarlos los dos.
 */

interface FilaTienda {
  name: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  city?: string | null;
}

interface FilaPlaza {
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  city?: string | null;
}

/**
 * Decide dónde recoge el mensajero: la tienda o su plaza.
 *
 * Antes era siempre la plaza, porque `stores` no guardaba ubicación y el local
 * vivía dentro de ella. Dejó de ser cierto: MercaMesa puede asociarse con una
 * plaza entera o con una sola tienda, y en el segundo caso no hay plaza de la
 * que sacar la dirección.
 *
 * La elección es por FUENTE COMPLETA, nunca campo por campo. Mezclar la
 * dirección de la tienda con las coordenadas de la plaza mandaría al mensajero a
 * la plaza a recoger algo que está en otro lado, y sin fallar: Pibox cotizaría
 * tan contento contra un punto equivocado.
 *
 * Vive acá y no en cada cargador porque son dos —cotización y despacho— y
 * arreglar uno solo dejaba al tendero sin poder despachar lo que el comprador
 * sí pudo pagar.
 */
export function resolverOrigen(
  tienda: FilaTienda,
  plaza: FilaPlaza | null | undefined
): BookingContext['origin'] {
  if (tienda.address) {
    return {
      address: tienda.address,
      latitude: tienda.latitude ?? null,
      longitude: tienda.longitude ?? null,
      city: tienda.city ?? null,
    };
  }

  if (plaza?.address) {
    return {
      address: plaza.address,
      latitude: plaza.latitude ?? null,
      longitude: plaza.longitude ?? null,
      city: plaza.city ?? null,
    };
  }

  // Nombra las dos salidas: hasta ahora decía solo "la plaza no tiene
  // dirección" y mandaba a corregir donde quizá no hacía falta. El tendero ve
  // este texto tal cual cuando marca "Listo Recogida".
  throw new PiboxDataError(
    `No hay dónde recoger los pedidos de "${tienda.name}": ni el comercio tiene dirección propia ni su plaza tiene dirección registrada. Cargue una de las dos para poder despachar.`
  );
}

/**
 * Carga de la base todo lo que Pibox necesita para un store_order.
 */
export async function loadBookingContext(
  supabase: SupabaseClient<any>,
  storeOrderId: string
): Promise<BookingContext> {
  const { data, error } = await supabase
    .from('store_orders')
    .select(
      `
      id,
      code,
      subtotal,
      notes,
      packing_notes,
      stores ( name, phone, local_address, address, latitude, longitude, city, marketplaces ( address, latitude, longitude, city ) ),
      orders (
        total,
        payment_status,
        delivery_addresses ( address_line, neighborhood, municipality, delivery_instructions, latitude, longitude ),
        profiles ( full_name, email, phone )
      )
    `
    )
    .eq('id', storeOrderId)
    .single();

  if (error || !data) {
    throw new PiboxDataError(error?.message || 'No se encontró el pedido del comercio');
  }

  const row = data as any;
  const store = row.stores;
  const marketplace = store?.marketplaces;
  const order = row.orders;
  const address = order?.delivery_addresses;
  const buyer = order?.profiles;

  if (!store) throw new PiboxDataError('El pedido no tiene comercio asociado');
  const origin = resolverOrigen(store, marketplace);
  if (!order) throw new PiboxDataError('El pedido de comercio no tiene orden asociada');
  if (!address?.address_line) {
    throw new PiboxDataError('La orden no tiene dirección de entrega registrada');
  }

  return {
    storeOrderId: row.id,
    code: row.code,
    subtotal: Number(row.subtotal || 0),
    orderTotal: Number(order.total || 0),
    paymentStatus: order.payment_status,
    // Lo que el tendero escribió de cómo va empacado es lo que el mensajero
    // necesita al recoger; la nota vieja del pedido queda como respaldo.
    notes: [row.packing_notes, row.notes].map((n) => (n ?? '').trim()).filter(Boolean).join(' · ') || null,
    store: {
      name: store.name,
      phone: store.phone ?? null,
      localAddress: store.local_address ?? null,
    },
    origin,
    destination: {
      addressLine: address.address_line,
      neighborhood: address.neighborhood ?? null,
      municipality: address.municipality,
      deliveryInstructions: address.delivery_instructions ?? null,
      latitude: address.latitude ?? null,
      longitude: address.longitude ?? null,
    },
    customer: {
      fullName: buyer?.full_name || 'Cliente',
      email: buyer?.email ?? null,
      phone: buyer?.phone ?? null,
    },
  };
}

/**
 * El contexto de un pedido ENTERO, para los que arma un patinador.
 *
 * Con varias tiendas en el pedido la reserva no es de ninguna: el mensajero
 * recoge un solo paquete en la bahía de la plaza, ya armado. Por eso el origen
 * es el de la plaza (todas las tiendas del pedido comparten punto de recogida),
 * la referencia es el código del pedido y el valor declarado es la suma de lo
 * que sí viaja: una tienda que canceló su parte no cuenta.
 *
 * Espera el cliente de servicio: quien pide el mensajero es el patinador, que
 * no es miembro de ninguna de las tiendas.
 */
export async function loadOrderBookingContext(
  service: SupabaseClient<any>,
  orderId: string,
  /** A quién llama el mensajero al llegar a la plaza: quien armó el pedido. */
  contactPhone: string | null = null
): Promise<BookingContext> {
  const { data, error } = await service
    .from('orders')
    .select(
      `
      id,
      code,
      total,
      payment_status,
      delivery_addresses ( address_line, neighborhood, municipality, delivery_instructions, latitude, longitude ),
      profiles ( full_name, email, phone ),
      store_orders (
        status, subtotal, split_index, packing_notes,
        stores ( name, local_address, address, latitude, longitude, city, marketplaces ( name, address, latitude, longitude, city ) )
      )
    `
    )
    .eq('id', orderId)
    .single();

  if (error || !data) {
    throw new PiboxDataError(error?.message || 'No se encontró el pedido');
  }

  const order = data as any;
  const address = order.delivery_addresses;
  const buyer = order.profiles;
  const partes = [...(order.store_orders ?? [])]
    .filter((so: any) => !['cancelled', 'returned'].includes(so.status))
    .sort((a: any, b: any) => a.split_index - b.split_index);

  if (partes.length === 0) throw new PiboxDataError('El pedido no tiene nada que despachar');
  if (!address?.address_line) {
    throw new PiboxDataError('La orden no tiene dirección de entrega registrada');
  }

  const primera = partes[0].stores;
  const plaza = primera?.marketplaces;

  return {
    storeOrderId: '',
    code: order.code,
    subtotal: partes.reduce((sum: number, so: any) => sum + Number(so.subtotal || 0), 0),
    orderTotal: Number(order.total || 0),
    paymentStatus: order.payment_status,
    notes: packingNotesForCourier(
      partes.map((so: any) => ({ storeName: so.stores?.name ?? 'Comercio', packingNotes: so.packing_notes ?? null }))
    ),
    store: {
      // Lo que lee el mensajero para saber a dónde ir dentro de la plaza.
      name: 'Bahía de despacho',
      // El de ninguna tienda: ya entregaron lo suyo y no sabrían del pedido.
      phone: contactPhone,
      localAddress: plaza?.name ?? null,
    },
    origin: resolverOrigen(primera, plaza),
    destination: {
      addressLine: address.address_line,
      neighborhood: address.neighborhood ?? null,
      municipality: address.municipality,
      deliveryInstructions: address.delivery_instructions ?? null,
      latitude: address.latitude ?? null,
      longitude: address.longitude ?? null,
    },
    customer: {
      fullName: buyer?.full_name || 'Cliente',
      email: buyer?.email ?? null,
      phone: buyer?.phone ?? null,
    },
  };
}

/**
 * Carga el mismo contexto pero SIN pedido: para cotizar en el carrito, cuando
 * todavía no existe ni la orden ni el `store_order`.
 *
 * `loadBookingContext` parte de un `store_order_id`, así que no sirve antes de
 * la compra. Acá se arma el contexto desde la tienda y la dirección de entrega,
 * y el resto del camino (`buildBookingPayload` → `estimateBooking`) se reutiliza
 * tal cual, de modo que lo que se cotiza es exactamente lo que después se
 * reserva.
 */
export async function loadQuoteContext(
  supabase: SupabaseClient<any>,
  input: { storeId: string; deliveryAddressId: string; buyerId: string; subtotal: number }
): Promise<BookingContext> {
  const [{ data: store, error: storeError }, { data: address, error: addressError }] =
    await Promise.all([
      supabase
        .from('stores')
        .select('name, phone, local_address, address, latitude, longitude, city, marketplaces ( address, latitude, longitude, city )')
        .eq('id', input.storeId)
        .maybeSingle(),
      supabase
        .from('delivery_addresses')
        .select('buyer_id, address_line, neighborhood, municipality, delivery_instructions, latitude, longitude')
        .eq('id', input.deliveryAddressId)
        .maybeSingle(),
    ]);

  if (storeError) throw new PiboxDataError(storeError.message);
  if (addressError) throw new PiboxDataError(addressError.message);
  if (!store) throw new PiboxDataError('El comercio del pedido no existe');
  if (!address?.address_line) {
    throw new PiboxDataError('La dirección de entrega seleccionada no existe');
  }
  // La dirección se vuelve a verificar acá aunque la ruta ya lo haga: cotizar con
  // la dirección de otra persona revelaría a dónde vive.
  if (address.buyer_id !== input.buyerId) {
    throw new PiboxDataError('La dirección de entrega no pertenece a este usuario');
  }

  const origin = resolverOrigen(store as any, (store as any).marketplaces);

  const { data: buyer } = await supabase
    .from('profiles')
    .select('full_name, email, phone')
    .eq('id', input.buyerId)
    .maybeSingle();

  return {
    // Todavía no existe el store_order; estos campos solo viajan en el payload
    // como referencia y no afectan la tarifa.
    storeOrderId: '',
    code: 'COTIZACION',
    subtotal: input.subtotal,
    orderTotal: input.subtotal,
    paymentStatus: 'pending',
    notes: null,
    store: {
      name: (store as any).name,
      phone: (store as any).phone ?? null,
      localAddress: (store as any).local_address ?? null,
    },
    origin,
    destination: {
      addressLine: address.address_line,
      neighborhood: address.neighborhood ?? null,
      municipality: address.municipality,
      deliveryInstructions: address.delivery_instructions ?? null,
      latitude: address.latitude ?? null,
      longitude: address.longitude ?? null,
    },
    customer: {
      fullName: buyer?.full_name || 'Cliente',
      email: buyer?.email ?? null,
      phone: buyer?.phone ?? null,
    },
  };
}

/**
 * Construye el payload de Pibox. Función pura: no toca red ni base de datos.
 *
 * @param requireCustomerPhone si es true (creación real) exige teléfono del
 *   comprador; para cotizar no hace falta porque nadie va a llamar a nadie.
 */
export function buildBookingPayload(
  ctx: BookingContext,
  options: { requireCustomerPhone?: boolean } = {}
): PiboxBookingEnvelope {
  const { requireCustomerPhone = true } = options;

  if (requireCustomerPhone && !ctx.customer.phone) {
    throw new PiboxDataError(
      'El comprador no tiene teléfono registrado y el mensajero necesita poder contactarlo.'
    );
  }

  // Pibox pide el indicativo y el número por separado. Los teléfonos se guardan
  // en E.164, así que se parten acá en vez de suponer que todos son de Colombia.
  const customerPhone = splitE164(ctx.customer.phone);
  const senderPhone = splitE164(ctx.store.phone);

  if (requireCustomerPhone && !customerPhone) {
    throw new PiboxDataError(
      'El teléfono del comprador no tiene un formato válido; el mensajero no podría llamarlo.'
    );
  }

  // Si alguna dirección no tiene coordenadas, Pibox geocodifica usando city_code.
  const originNeedsGeocoding = ctx.origin.latitude === null || ctx.origin.longitude === null;
  const destinationNeedsGeocoding =
    ctx.destination.latitude === null || ctx.destination.longitude === null;
  const needsGeocoding = originNeedsGeocoding || destinationNeedsGeocoding;

  const destinationCityCode = toPiboxCityCode(ctx.destination.municipality);
  const originCityCode = toPiboxCityCode(ctx.origin.city);

  /**
   * `city_code` es uno solo para toda la reserva, así que solo se puede tomar el
   * de la plaza cuando la entrega es en ese mismo municipio.
   *
   * Antes se hacía `destino ?? origen` sin condición, y eso es peligroso: hay
   * direcciones en Sabaneta y Nobsa, que no están en PIBOX_CITY_CODES. Con el
   * fallback, Pibox recibía el código de Medellín y buscaba "Calle 78s #40-211"
   * DENTRO de Medellín — el domicilio salía a un punto equivocado y nadie se
   * enteraba. Es preferible rechazar y pedir las coordenadas.
   */
  const cityCode = destinationNeedsGeocoding
    ? destinationCityCode
    : destinationCityCode ?? originCityCode;

  if (needsGeocoding && !cityCode) {
    const municipality = ctx.destination.municipality || 'la dirección de entrega';
    throw new PiboxDataError(
      `La dirección de entrega no tiene ubicación en el mapa y "${municipality}" no es una ciudad que Pibox pueda geocodificar. Marca el punto en el mapa para poder despachar.`
    );
  }

  /*
   * Sin contraentrega: solo se pide mensajero para pedidos con el pago aprobado
   * (lo exige `POST /api/pibox/bookings`). Antes, si el pago no estaba
   * aprobado, el mensajero salía a cobrar el total en la puerta, algo que la
   * cuenta de Picap ni siquiera tiene habilitado.
   */

  /**
   * Segunda línea de la dirección de destino: el barrio y las indicaciones que
   * dejó el comprador ("apartamento 302, segundo piso").
   *
   * Es el mismo campo con el que arriba se le dice al conductor qué local buscar
   * dentro de la plaza. Se combinan en vez de reemplazar: el barrio ayuda a
   * ubicar la zona y las indicaciones a rematar en la puerta. Sin indicaciones
   * queda solo el barrio, exactamente como antes.
   */
  const destinationSecondaryAddress = [ctx.destination.neighborhood, ctx.destination.deliveryInstructions]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' · ');

  return {
    booking: {
      address: ctx.origin.address,
      // Le indica al conductor qué local buscar. Cuando la tienda está dentro de
      // una plaza, `local_address` ("Local 234, pasillo 3") es justo el dato que
      // le falta para encontrarla: la columna existía y no llegaba a ningún lado.
      secondary_address: [ctx.store.name, ctx.store.localAddress]
        .filter(Boolean)
        .join(' — '),
      ...(ctx.origin.latitude !== null && ctx.origin.longitude !== null
        ? { lat: Number(ctx.origin.latitude), lon: Number(ctx.origin.longitude) }
        : {}),
      // El indicativo sale del propio número y ya no está escrito a mano: desde
      // que los formularios tienen selector de país, dar por hecho el 57 sería
      // mandarle a Pibox un indicativo que no corresponde.
      ...(senderPhone
        ? {
            sender_phone: senderPhone.nationalNumber,
            sender_country_code: senderPhone.countryCode,
          }
        : {}),
      requested_service_type_id: getPiboxServiceTypeId(),
      return_to_origin: false,
      requires_a_driver_with_base_money: false,
      scheduled_at: null,
      ...(needsGeocoding && cityCode ? { city_code: cityCode } : {}),
      stops: [
        {
          address: ctx.destination.addressLine,
          ...(destinationSecondaryAddress
            ? { secondary_address: destinationSecondaryAddress }
            : {}),
          ...(ctx.destination.latitude !== null && ctx.destination.longitude !== null
            ? {
                lat: Number(ctx.destination.latitude),
                lon: Number(ctx.destination.longitude),
              }
            : {}),
          customer: {
            name: ctx.customer.fullName,
            country_code: customerPhone?.countryCode ?? '57',
            phone: customerPhone?.nationalNumber ?? '',
            ...(ctx.customer.email ? { email: ctx.customer.email } : {}),
          },
          packages: [
            {
              indications: ctx.notes || 'Pedido Mercamesa',
              declared_value: {
                sub_units: toSubUnits(ctx.subtotal),
                currency: 'COP',
              },
              reference: `Mercamesa ${ctx.code}`,
              counter_delivery: false,
              collected_value: null,
              size_cd: getPiboxDefaultPackageSizeCd(),
            },
          ],
        },
      ],
    },
  };
}
