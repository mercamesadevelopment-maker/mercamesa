import { describe, expect, it } from 'vitest';
import { toOrderDetail, type DetailRows } from '@/lib/orders/buyer-orders';
import {
  toAviso,
  toHandoffAviso,
  toPickupCodeAviso,
  toStoreNewOrderAviso,
  toStorePayoutAviso,
  type BookingCodes,
  type HandoffContext,
} from './build-payload';
import { toStoreQueue } from '@/lib/orders/store-queue';
import {
  avisoId,
  cancelacionView,
  FEED_MAX_LIMIT,
  handoffSides,
  handoffTargets,
  lineaFor,
  pickupHandlerRole,
  feedWindow,
  isNotifiable,
  nextCursor,
  parseFeedQuery,
  partesParaAvisoDeTienda,
  skipReason,
  type EventRow,
  type Recipient,
} from './rules';

const q = (s: string) => parseFeedQuery(new URLSearchParams(s));

describe('consulta de avisos: parámetros', () => {
  it('sin nada empieza en 0 con el límite por defecto', () => {
    expect(q('')).toEqual({ desde: 0, limite: 50 });
    expect(q('desde=1234&limite=100')).toEqual({ desde: 1234, limite: 100 });
  });

  it('rechaza un cursor o un límite que no son números, y un límite fuera de rango', () => {
    for (const malo of ['desde=-1', 'desde=abc', 'limite=0', `limite=${FEED_MAX_LIMIT + 1}`, 'limite=1.5']) {
      expect(q(malo)).toHaveProperty('error');
    }
  });
});

describe('consulta de avisos: cursor', () => {
  const ahora = new Date('2026-11-05T15:00:00Z');

  it('deja 5 segundos de margen, y la primera consulta solo trae la última hora', () => {
    expect(feedWindow(0, ahora)).toEqual({ desdeFecha: '2026-11-05T14:00:00.000Z', hasta: '2026-11-05T14:59:55.000Z' });
    expect(feedWindow(10, ahora).desdeFecha).toBeNull();
  });

  it('avanza hasta el último evento leído, y sin eventos se queda donde estaba', () => {
    expect(nextCursor(10, [{ seq: 11 }, { seq: 14 }, { seq: 12 }])).toBe(14);
    expect(nextCursor(10, [])).toBe(10);
  });
});

describe('qué se avisa', () => {
  const ev = (event_type: EventRow['event_type'], status_to: string | null = null) => ({ event_type, status_to });

  it('pedido de una tienda: todo', () => {
    for (const s of ['packing', 'at_collection', 'dispatched', 'delivered', 'cancelled']) {
      expect(isNotifiable(ev('parte_estado', s), 'store')).toBe(true);
    }
  });

  it('pedido de varias tiendas: sin los estados intermedios de cada parte', () => {
    for (const s of ['packing', 'at_collection', 'dispatched']) expect(isNotifiable(ev('parte_estado', s), 'consolidated')).toBe(false);
    for (const s of ['delivered', 'cancelled', 'returned']) expect(isNotifiable(ev('parte_estado', s), 'consolidated')).toBe(true);
    expect(isNotifiable(ev('pedido_confirmado'), 'consolidated')).toBe(true);
    expect(isNotifiable(ev('domicilio_en_camino'), 'consolidated')).toBe(true);
  });

  it('solo a compradores activos con el teléfono verificado y los avisos encendidos', () => {
    const r: Recipient = { full_name: 'Ana', phone: '+573001112233', phone_verified_at: '2026-11-04', whatsapp_notifications: true, is_active: true };
    expect(skipReason(r)).toBeNull();
    expect(skipReason(null)).toBe('sin_cuenta');
    expect(skipReason({ ...r, is_active: false })).toBe('sin_cuenta');
    expect(skipReason({ ...r, phone_verified_at: null })).toBe('sin_telefono_verificado');
    expect(skipReason({ ...r, whatsapp_notifications: false })).toBe('avisos_apagados');
  });
});

describe('el aviso', () => {
  const rows: DetailRows = {
    order: {
      id: 'o1', code: 'MM-2026-000100', created_at: '2026-11-05T14:00:00Z', status: 'dispatched', payment_status: 'approved', total: 23000,
      subtotal: 15000, delivery_fee: 8000, service_commission_amount: 0, messages_amount: 0, platform_commission_amount: 0,
      discount: 0, credit_applied: 0, delivery_address_snapshot: { municipality: 'Medellín', neighborhood: 'Laureles', address_line: 'Cra 70 # 1-2' },
    },
    parts: [{ id: 'so1', order_id: 'o1', store_id: 's1', code: 'MM-2026-000100-1', status: 'dispatched', split_index: 1, stores: { name: 'Frutas Ana' } }],
    items: [{ catalog_name: 'Papa criolla', unit_name: 'kg', quantity: 2, unit_price: 5000, total_price: 10000, store_products: { store_id: 's1' } }],
    history: [{ store_order_id: 'so1', status: 'packing', created_at: '2026-11-05T14:10:00Z' }],
    bookings: [{
      booking_id: 'B1', store_order_id: 'so1', status_cd: 6, driver_name: 'Luis', driver_phone: '+573009999999', vehicle_plates: 'ABC123',
      tracking_link: 'https://seguimiento', is_active: true, updated_at: '2026-11-05T14:30:00Z',
      validation_code: '4321', pickup_validation_code: '8765',
    } as any],
  };
  const ev: EventRow = { seq: 7, id: 'e1', event_type: 'domicilio_en_camino', order_id: 'o1', store_order_id: 'so1', status_to: null, created_at: '2026-11-05T14:31:00Z' };
  const r: Recipient = { full_name: 'Ana', phone: '+573001112233', phone_verified_at: '2026-11-04', whatsapp_notifications: true, is_active: true };
  const aviso = toAviso(ev, toOrderDetail(rows), r, 'MM-2026-000100-1');

  it('trae lo que necesita la plantilla', () => {
    expect(aviso).toMatchObject({
      id: 'e1', seq: 7, tipo: 'domicilio_en_camino', linea: 'compradores',
      destinatario: { telefono: '+573001112233', nombre: 'Ana', rol: 'comprador' },
      parte: { codigo: 'MM-2026-000100-1', tienda: 'Frutas Ana' },
      domicilio: { seguimiento: 'https://seguimiento', conductor: 'Luis', placa: 'ABC123' },
    });
    expect(aviso.pedido.codigo).toBe('MM-2026-000100');
    expect(aviso.pedido.partes[0].productos[0]).toMatchObject({ nombre: 'Papa criolla', cantidad: 2, unidad: 'kg' });
  });

  it('fuera de «domicilio recogido» no lleva los códigos del domicilio, el teléfono del conductor ni el historial', () => {
    const texto = JSON.stringify(aviso);
    expect(texto).not.toMatch(/4321|8765|573009999999|historial/);
  });

  it('un cambio de estado lleva el estado nuevo con su texto', () => {
    const cambio = toAviso({ ...ev, event_type: 'parte_estado', status_to: 'delivered' }, toOrderDetail(rows), r, 'MM-2026-000100-1');
    expect(cambio.estado_nuevo).toEqual({ estado: 'delivered', estado_texto: 'Entregado' });
    expect(cambio.domicilio).toBeNull();
  });

  it('«producto cancelado» lleva qué se canceló y el saldo, sin estado nuevo', () => {
    const cancelado = toAviso(
      { ...ev, event_type: 'producto_cancelado', status_to: 'refund-1' },
      toOrderDetail(rows),
      r,
      'MM-2026-000100-1',
      null,
      { productos: [{ nombre: 'Papa criolla', cantidad: 1, unidad: 'kg' }], saldo_abonado: 5000 }
    );
    expect(cancelado.estado_nuevo).toBeNull();
    expect(cancelado).toMatchObject({
      tipo: 'producto_cancelado',
      producto_cancelado: { productos: [{ nombre: 'Papa criolla', cantidad: 1, unidad: 'kg' }], saldo_abonado: 5000 },
    });
    // Los demás avisos no traen ese bloque.
    expect(aviso).not.toHaveProperty('producto_cancelado');
  });

  it('una parte cancelada dice quién canceló, por qué y cuánto se abonó', () => {
    const cancelacion = { quien: 'comprador' as const, motivo: 'Ya no lo necesito', saldo_abonado: 23688, pedido_completo: false };
    const cancelada = toAviso({ ...ev, event_type: 'parte_estado', status_to: 'cancelled' }, toOrderDetail(rows), r, 'MM-2026-000100-1', null, null, cancelacion);
    expect(cancelada).toMatchObject({ estado_nuevo: { estado: 'cancelled' }, parte: { codigo: 'MM-2026-000100-1' }, cancelacion });
    // El pedido completo cancelado de una vez: un aviso sin parte.
    const delPedido = toAviso({ ...ev, event_type: 'parte_estado', status_to: 'cancelled', store_order_id: null }, toOrderDetail(rows), r, null, null, null, { ...cancelacion, pedido_completo: true });
    expect(delPedido.parte).toBeNull();
    expect(delPedido).toMatchObject({ cancelacion: { pedido_completo: true } });
    // Solo en la cancelación: no en otro estado ni en «producto cancelado».
    expect(toAviso({ ...ev, event_type: 'parte_estado', status_to: 'delivered' }, toOrderDetail(rows), r, 'MM-2026-000100-1', null, null, cancelacion)).not.toHaveProperty('cancelacion');
    expect(toAviso({ ...ev, event_type: 'producto_cancelado', status_to: 'refund-1' }, toOrderDetail(rows), r, 'MM-2026-000100-1', null, null, cancelacion)).not.toHaveProperty('cancelacion');
  });

  it('«domicilio recogido» le lleva al comprador su código de entrega, y no el de recogida', () => {
    const codes: BookingCodes = { pickup_validation_code: '8765', validation_code: '4321', driver_name: 'Luis', vehicle_plates: 'ABC123' };
    const recogido = toAviso({ ...ev, event_type: 'domicilio_recogido' }, toOrderDetail(rows), r, 'MM-2026-000100-1', codes);
    expect(recogido.domicilio).toMatchObject({ codigo_entrega: '4321', conductor: 'Luis', placa: 'ABC123' });
    expect(JSON.stringify(recogido)).not.toMatch(/8765|573009999999/);
    // El de «en camino» no lo lleva aunque la reserva ya lo tenga.
    expect(toAviso(ev, toOrderDetail(rows), r, 'MM-2026-000100-1', codes).domicilio).not.toHaveProperty('codigo_entrega');
  });

  it('lleva el tiempo estimado: el recorrido y, ya recogido, la hora de llegada', () => {
    const conTiempo: DetailRows = {
      ...rows,
      bookings: [{ ...rows.bookings[0], estimated_trip_minutes: 15, picked_up_at: '2026-11-05T14:30:00Z' }],
    };
    expect(toAviso(ev, toOrderDetail(conTiempo), r, 'MM-2026-000100-1').domicilio).toMatchObject({
      minutos_estimados: 15,
      llega_hacia: '2026-11-05T14:45:00.000Z',
    });
    // Una reserva pedida antes de guardar el tiempo: los dos en null.
    expect(aviso.domicilio).toMatchObject({ minutos_estimados: null, llega_hacia: null });
  });
});

describe('códigos de Pibox', () => {
  const sinNada = { runnerRequired: false, logisticsRequired: false };

  it('el código de recogida va a quien entrega el paquete al mensajero', () => {
    expect(pickupHandlerRole('store', { runnerRequired: true, logisticsRequired: true })).toBe('tendero');
    expect(pickupHandlerRole('consolidated', { runnerRequired: true, logisticsRequired: true })).toBe('logistica');
    expect(pickupHandlerRole('consolidated', { runnerRequired: false, logisticsRequired: true })).toBe('logistica');
    expect(pickupHandlerRole('consolidated', { runnerRequired: true, logisticsRequired: false })).toBe('patinador');
    expect(pickupHandlerRole('consolidated', sinNada)).toBe('tendero');
  });

  it('la línea: compradores para el comprador, tenderos para el resto', () => {
    expect(lineaFor('comprador')).toBe('compradores');
    for (const rol of ['tendero', 'logistica', 'patinador'] as const) expect(lineaFor(rol)).toBe('tenderos');
  });

  it('el id de un aviso repartido es un UUID estable, distinto por persona, sin el id de la cuenta', () => {
    const a = avisoId('e1', 'u1');
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(avisoId('e1', 'u1')).toBe(a);
    expect(avisoId('e1', 'u2')).not.toBe(a);
    expect(a).not.toContain('u1');
  });

  const booking: BookingCodes = {
    pickup_validation_code: '8765', validation_code: '4321', driver_name: 'Luis', vehicle_plates: 'ABC123',
  };
  const ev: EventRow = { seq: 9, id: 'e9', event_type: 'codigo_recogida', order_id: 'o1', store_order_id: 'so1', status_to: null, created_at: '2026-11-05T14:20:00Z' };
  const tendero = { id: 'u7', rol: 'tendero' as const, full_name: 'Ana', phone: '+573005556677', phone_verified_at: '2026-11-04', whatsapp_notifications: true, is_active: true };

  it('el aviso de recogida trae lo que pidió Meteor y nada del comprador', () => {
    const aviso = toPickupCodeAviso(ev, tendero, {
      orderCode: 'MM-2026-000100', part: { codigo: 'MM-2026-000100-1', tienda: 'Frutas Ana' }, tiendas: ['Frutas Ana'], booking,
    });
    expect(aviso).toMatchObject({
      seq: 9, tipo: 'codigo_recogida', linea: 'tenderos',
      destinatario: { telefono: '+573005556677', nombre: 'Ana', rol: 'tendero' },
      pedido: { codigo: 'MM-2026-000100' },
      parte: { codigo: 'MM-2026-000100-1', tienda: 'Frutas Ana' },
      recogida: { codigo: '8765', conductor: 'Luis', placa: 'ABC123', lugar: 'tienda' },
    });
    expect(aviso.id).toBe(avisoId('e9', 'u7'));
    expect(JSON.stringify(aviso)).not.toMatch(/4321|direccion|valores|u7/);
  });

  it('en la bahía: sin parte, con todas las tiendas, y sin conductor si aún no hay', () => {
    const aviso = toPickupCodeAviso({ ...ev, store_order_id: null }, { ...tendero, rol: 'logistica' }, {
      orderCode: 'MM-2026-000100', part: null, tiendas: ['Frutas Ana', 'Carnes Luis'],
      booking: { ...booking, driver_name: null, vehicle_plates: null },
    });
    expect(aviso.parte).toBeNull();
    expect(aviso.tiendas).toEqual(['Frutas Ana', 'Carnes Luis']);
    expect(aviso.recogida).toEqual({ codigo: '8765', conductor: null, placa: null, lugar: 'bahia' });
    expect(aviso.destinatario.rol).toBe('logistica');
  });
});

describe('pedido nuevo para la tienda', () => {
  const ev: EventRow = { seq: 11, id: 'e11', event_type: 'pedido_confirmado', order_id: 'o1', store_order_id: null, status_to: null, created_at: '2026-12-02T15:00:00Z' };
  const [parte] = toStoreQueue(
    [{
      id: 'so1', order_id: 'o1', store_id: 's1', code: 'MM-2026-000200-1', status: 'confirmed', created_at: '2026-12-02T14:59:00Z',
      subtotal: 28000, notes: 'Plátanos maduros', packing_notes: null, has_refrigerated: true,
      orders: {
        code: 'MM-2026-000200', fulfillment: 'consolidated', client_id: null,
        delivery_address_snapshot: { neighborhood: 'Laureles', address_line: 'Calle 33 # 70-10', phone: '3001112233' },
        profiles: { full_name: 'María Fernanda Ríos' },
      },
    }],
    [
      { order_id: 'o1', catalog_name: 'Plátano', unit_name: 'kg', quantity: 2, unit_price: 4000, total_price: 8000, store_products: { store_id: 's1' } },
      { order_id: 'o1', catalog_name: 'Tilapia', unit_name: 'kg', quantity: 1, unit_price: 20000, total_price: 20000, store_products: { store_id: 's1' } },
      { order_id: 'o1', catalog_name: 'Queso', unit_name: 'und', quantity: 1, unit_price: 9000, total_price: 9000, store_products: { store_id: 's2' } },
    ],
    []
  );
  const diana = { id: 'u9', full_name: 'Diana', phone: '+14014414138', phone_verified_at: '2026-12-01', whatsapp_notifications: true, is_active: true, rol: 'tendero' as const };

  it('trae la parte de su tienda: productos con precio, total, notas, refrigerado y barrio', () => {
    const aviso = toStoreNewOrderAviso(ev, diana, { ...parte, storeName: 'Verduras y pescados' });
    expect(aviso).toEqual({
      id: avisoId('e11', 'u9'),
      seq: 11,
      tipo: 'pedido_nuevo_tienda',
      linea: 'tenderos',
      ocurrio_en: '2026-12-02T15:00:00Z',
      destinatario: { telefono: '+14014414138', nombre: 'Diana', rol: 'tendero' },
      pedido: { codigo: 'MM-2026-000200' },
      parte: {
        codigo: 'MM-2026-000200-1',
        tienda: 'Verduras y pescados',
        barrio: 'Laureles',
        refrigerado: true,
        varias_tiendas: true,
        notas_del_comprador: 'Plátanos maduros',
        notas_de_empaque: null,
        productos: [
          { nombre: 'Plátano', cantidad: 2, unidad: 'kg', precio_unitario: 4000, total: 8000 },
          { nombre: 'Tilapia', cantidad: 1, unidad: 'kg', precio_unitario: 20000, total: 20000 },
        ],
        total: 28000,
      },
    });
  });

  it('del comprador no lleva nombre, dirección ni teléfono; cada persona tiene su id', () => {
    const aviso = toStoreNewOrderAviso(ev, diana, { ...parte, storeName: 'Verduras y pescados' });
    expect(JSON.stringify(aviso)).not.toMatch(/María|Ríos|Calle 33|3001112233|Queso|u9/);
    expect(toStoreNewOrderAviso(ev, { ...diana, id: 'u10' }, { ...parte, storeName: 'x' }).id).not.toBe(aviso.id);
  });

  it('sin notas manda null, no texto vacío', () => {
    const aviso = toStoreNewOrderAviso(ev, diana, { ...parte, buyerNotes: '', packingNotes: '  ', storeName: 'x' });
    expect(aviso.parte.notas_del_comprador).toBeNull();
    expect(aviso.parte.notas_de_empaque).toBeNull();
  });

  it('no se avisan las partes canceladas o devueltas ni las ventas de mostrador', () => {
    const p = (status: string, inStore = false) => ({ status, inStore });
    expect(partesParaAvisoDeTienda([p('confirmed'), p('paid'), p('cancelled'), p('returned'), p('confirmed', true)])).toEqual([
      p('confirmed'),
      p('paid'),
    ]);
  });
});

describe('avisos de traspaso', () => {
  const facts = {
    buyerId: 'comprador',
    storeTeam: ['tendero-1', 'tendero-2'],
    collectedBy: 'patinador',
    bayReceivedBy: 'logistica',
    dispatchedBy: 'despacho',
  };
  const quien = (tipo: string, status: string | null, f = facts) =>
    handoffTargets({ event_type: tipo as EventRow['event_type'], status_to: status }, f).map((t) => `${t.rol}:${t.userId}`);

  it('recogida: el comercio entrega y el patinador recibe', () => {
    expect(quien('traspaso_registrado', 'recogida')).toEqual(['tendero:tendero-1', 'tendero:tendero-2', 'patinador:patinador']);
  });

  it('recepción en bahía: quien la llevó y logística', () => {
    expect(quien('traspaso_registrado', 'recepcion_bahia')).toEqual(['patinador:patinador', 'logistica:logistica']);
    // Sin patinador, la llevó el comercio.
    expect(quien('traspaso_registrado', 'recepcion_bahia', { ...facts, collectedBy: null })).toEqual([
      'tendero:tendero-1',
      'tendero:tendero-2',
      'logistica:logistica',
    ]);
    expect(handoffSides('recepcion_bahia', false)).toEqual({ momento: 'recepcion_bahia', entrega: 'tendero', recibe: 'logistica' });
  });

  it('novedad: comprador, comercio, patinador y logística; salida: quien despachó; entrega: el comercio', () => {
    expect(quien('novedad_traspaso', null)).toEqual([
      'comprador:comprador',
      'tendero:tendero-1',
      'tendero:tendero-2',
      'patinador:patinador',
      'logistica:logistica',
    ]);
    expect(quien('salida_bahia', null)).toEqual(['logistica:despacho']);
    expect(quien('salida_bahia', null, { ...facts, dispatchedBy: null })).toEqual([]);
    expect(quien('entrega_registrada', 'delivered')).toEqual(['tendero:tendero-1', 'tendero:tendero-2']);
  });

  it('una persona con dos papeles recibe un solo aviso', () => {
    expect(quien('novedad_traspaso', null, { ...facts, collectedBy: 'logistica' })).toEqual([
      'comprador:comprador',
      'tendero:tendero-1',
      'tendero:tendero-2',
      'patinador:logistica',
    ]);
  });

  const ev: EventRow = {
    seq: 9,
    id: '11111111-1111-4111-8111-111111111111',
    event_type: 'novedad_traspaso',
    order_id: 'o',
    store_order_id: 'p',
    status_to: null,
    created_at: '2026-12-11T15:00:00Z',
  };
  const persona = { id: 'u', full_name: 'Ana', phone: '+573001112233', phone_verified_at: 'x', whatsapp_notifications: true, is_active: true };
  const ctx: HandoffContext = {
    orderCode: 'MM-2026-000001',
    part: { codigo: 'MM-2026-000001-1', tienda: 'Tienda A' },
    traspaso: null,
    salida: null,
    observacion: 'Bolsa rota',
  };

  it('la observación de logística es para el equipo, no para el comprador', () => {
    expect(toHandoffAviso(ev, persona, 'comprador', ctx).novedad).toEqual({ observacion: null });
    expect(toHandoffAviso(ev, persona, 'comprador', ctx).linea).toBe('compradores');
    expect(toHandoffAviso(ev, persona, 'tendero', ctx).novedad).toEqual({ observacion: 'Bolsa rota' });
    expect(toHandoffAviso(ev, persona, 'tendero', ctx).linea).toBe('tenderos');
  });

  it('no lleva códigos de Pibox', () => {
    const texto = JSON.stringify(toHandoffAviso({ ...ev, event_type: 'salida_bahia' }, persona, 'logistica', {
      ...ctx,
      salida: { tiendas: ['Tienda A'], conductor: 'Luis', placa: 'ABC123' },
    }));
    expect(texto).not.toMatch(/codigo_(recogida|entrega)|validation/);
    expect(texto).toContain('ABC123');
  });
});

describe('aviso de pago al comercio', () => {
  const ev: EventRow = {
    seq: 20,
    id: '22222222-2222-4222-8222-222222222222',
    event_type: 'pago_al_comercio',
    order_id: null,
    store_order_id: null,
    payout_id: 'payout',
    store_id: 'tienda',
    status_to: 'lote',
    created_at: '2026-12-12T15:00:00Z',
  };
  const persona = { id: 'u', full_name: 'Alirio', phone: '+573001112233', phone_verified_at: 'x', whatsapp_notifications: true, is_active: true };

  it('dice qué órdenes se pagaron, los descuentos y el total, por la línea de comerciantes', () => {
    const aviso = toStorePayoutAviso(ev, persona, {
      consecutive: 14,
      tienda: 'Guarapazo',
      ordenes: [
        { codigo: 'MM-2026-001-1', valor: 3000 },
        { codigo: 'MM-2026-002-1', valor: 2000 },
      ],
      descuentos: [{ codigo: 'MM-2026-000-1', valor: -500 }],
    });
    expect(aviso).toMatchObject({
      tipo: 'pago_al_comercio',
      linea: 'tenderos',
      destinatario: { rol: 'tendero', nombre: 'Alirio' },
      liquidacion: { consecutivo: 14 },
      tienda: 'Guarapazo',
      total_pagado: 4500,
    });
    expect(JSON.stringify(aviso)).not.toMatch(/cuenta|account|breb/i);
  });
});

describe('la cancelación en el aviso', () => {
  // Meteor le decía «el comercio canceló» a un comprador que canceló él mismo:
  // el aviso no traía quién, ni el motivo, ni lo abonado.
  const cancelada = (cancelled_at: string | null = '2026-12-24T10:00:00Z') => ({ status: 'cancelled', cancelled_at });

  it('quién canceló, en el lenguaje de Meteor', () => {
    const base = { reason: null, refunds: [], parts: [cancelada()], at: null };
    expect(cancelacionView({ ...base, actor: 'store' }).quien).toBe('comercio');
    expect(cancelacionView({ ...base, actor: 'buyer' }).quien).toBe('comprador');
    expect(cancelacionView({ ...base, actor: 'admin' }).quien).toBe('mercamesa');
    // Anterior a que se guardara: no se adivina.
    expect(cancelacionView({ ...base, actor: null }).quien).toBeNull();
  });

  it('el motivo vacío llega en null, y el saldo suma las devoluciones de esta cancelación', () => {
    expect(
      cancelacionView({
        actor: 'buyer',
        reason: '  ',
        refunds: ['10659.00', 13029],
        parts: [cancelada(), { status: 'confirmed', cancelled_at: null }],
        at: '2026-12-24T10:00:00Z',
      })
    ).toEqual({ quien: 'comprador', motivo: null, saldo_abonado: 23688, pedido_completo: false });
  });

  it('pedido completo cuando con esta cancelación no quedó nada en pie', () => {
    const v = (parts: { status: string; cancelled_at: string | null }[], at: string | null = null) =>
      cancelacionView({ actor: 'admin', reason: 'Sin cobertura', refunds: [], parts, at }).pedido_completo;
    expect(v([cancelada(), { status: 'returned', cancelled_at: null }])).toBe(true);
    expect(v([cancelada(), { status: 'packing', cancelled_at: null }])).toBe(false);
    expect(v([])).toBe(false);
  });

  it('una parte cancelada después no cambia el aviso de la primera', () => {
    // El comprador canceló una parte a las 10:00 y el comercio la otra a las 10:05;
    // Meteor lee el primer aviso después de las 10:05.
    const partes = [cancelada('2026-12-24T10:00:00Z'), cancelada('2026-12-24T10:05:00Z')];
    const v = (at: string) => cancelacionView({ actor: 'buyer', reason: null, refunds: [], parts: partes, at }).pedido_completo;
    expect(v('2026-12-24T10:00:00Z')).toBe(false);
    expect(v('2026-12-24T10:05:00Z')).toBe(true);
  });
});
