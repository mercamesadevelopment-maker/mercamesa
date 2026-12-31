import { describe, expect, it, vi } from 'vitest';

// La URL de las fotos sale de la URL de Supabase, que se lee al cargar el módulo.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
});

import { toStoreOrderCard } from './store-order-card';

const pedido = { code: 'MM-2026-000100', fulfillment: 'consolidated', payment_status: 'approved' };

const parte = (id: string, storeId: string, split: number) => ({
  id,
  order_id: 'pedido-1',
  store_id: storeId,
  code: `MM-2026-000100-${split}`,
  status: 'confirmed',
  subtotal: 5000,
  orders: pedido,
});

const items = [
  { id: 'i-a', order_id: 'pedido-1', catalog_name: 'Tomate', quantity: 1, unit_price: 5000, store_products: { store_id: 'tienda-a' } },
  { id: 'i-b', order_id: 'pedido-1', catalog_name: 'Papa', quantity: 2, unit_price: 2500, store_products: { store_id: 'tienda-b' } },
];

describe('toStoreOrderCard', () => {
  it('las dos partes de un pedido de varias tiendas son tarjetas distintas', () => {
    const a = toStoreOrderCard(parte('parte-a', 'tienda-a', 1), items);
    const b = toStoreOrderCard(parte('parte-b', 'tienda-b', 2), items);

    // Antes las dos tenían el id del pedido, y una acción sobre la B caía en la A.
    expect(a.id).not.toBe(b.id);
    expect(a.id).toBe('parte-a');
    expect(b.storeOrderId).toBe('parte-b');
  });

  it('cada tarjeta lleva solo los productos de su tienda', () => {
    const a = toStoreOrderCard(parte('parte-a', 'tienda-a', 1), items);
    const b = toStoreOrderCard(parte('parte-b', 'tienda-b', 2), items);

    expect(a.items.map((i) => i.name)).toEqual(['Tomate']);
    expect(b.items.map((i) => i.name)).toEqual(['Papa']);
  });

  it('marca el pedido como de varias tiendas', () => {
    expect(toStoreOrderCard(parte('parte-a', 'tienda-a', 1), items).fulfillment).toBe('consolidated');
  });

  it('cada producto lleva su unidad y la foto del catálogo, si la tiene', () => {
    const conFoto = [
      {
        id: 'i-c',
        order_id: 'pedido-1',
        catalog_name: 'Cebolla',
        quantity: 1.5,
        unit_price: 4000,
        unit_name: 'kg',
        store_products: { store_id: 'tienda-a', catalog_products: { image_url: 'imgs/c/img-1.jpg' } },
      },
      ...items,
    ];
    const [cebolla, tomate] = toStoreOrderCard(parte('parte-a', 'tienda-a', 1), conFoto).items;

    expect(cebolla.unit).toBe('kg');
    expect(cebolla.image).toMatch(/products\/imgs\/c\/img-1__thumb\.webp$/);
    // Antes el renglón solo tenía el emoji: la consulta no traía la foto.
    expect(tomate.image).toBeUndefined();
  });

  it('separa lo que se le paga al comercio del total del pedido completo', () => {
    // MM-2026-001114: el detalle mostraba los productos de una parte ($269.820)
    // como «Total a cobrar», junto a los gastos del pedido entero ($545.270).
    const card = toStoreOrderCard(
      {
        ...parte('parte-a', 'tienda-a', 1),
        subtotal: 269820,
        orders: {
          ...pedido,
          subtotal: 545270,
          total: 669638,
          service_commission_amount: 16304,
          platform_commission_amount: 84344,
          store_orders: [{ id: 'parte-a' }, { id: 'parte-b' }, { id: 'parte-c' }],
        },
      },
      [{ ...items[0], unit_price: 269820 }]
    );

    expect(card.storePayout?.total).toBe(269820);
    expect(card.orderSubtotal).toBe(545270);
    expect(card.orderTotal).toBe(669638);
    expect(card.partCount).toBe(3);
  });
});
