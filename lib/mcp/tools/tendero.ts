import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { loadStoreQueue, STORE_QUEUE_MAX } from '@/lib/orders/store-queue';
import { loadStoreStatement } from '@/lib/payouts/store-statement';
import { INVENTORY_PAGE_SIZE, searchStoreInventory } from '@/lib/store-products/store-inventory';
import { loadStorePriceHistory, STORE_PRICE_HISTORY_MAX } from '@/lib/store-products/price-history';
import { asStoreMember } from '../store-member';
import { fail, ok } from '../result';
import { toInventoryView, toPriceChangeView, toStatementView, toStoreQueueView } from '../views';
import { pagina, telefono } from './schemas';

export const tienda = z
  .string()
  .max(120)
  .optional()
  .describe('El nombre del comercio, solo si la persona tiene varios. Con uno, no hace falta.');

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha AAAA-MM-DD');

const hoyEnBogota = () => new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
const haceDias = (dias: number) => new Date(Date.now() - 5 * 60 * 60 * 1000 - dias * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

export function registerTendero(server: McpServer) {
  server.registerTool(
    'pedidos_del_tendero',
    {
      title: 'Pedidos del comercio',
      description:
        'Las partes de pedido del comercio de la persona del teléfono, lo más urgente primero: las que hay que preparar, las que se ' +
        'están empacando, las listas para recoger y las que van en camino. Solo pedidos pagados. De cada una: productos de su comercio, ' +
        'notas del comprador y de empaque, si es refrigerado, si va junto con otros comercios, el estado del domicilio y `siguiente` ' +
        '(el paso que sigue, para cambiar_estado_subpedido; `null` cuando lo da otro: con mensajero de Picap, «En Camino» y «Entregado» ' +
        'los pone Picap). Del comprador solo el primer nombre y el barrio. Nunca trae códigos.',
      inputSchema: z.object({
        telefono,
        tienda,
        incluir_cerrados: z.boolean().optional().describe('También las entregadas, canceladas y devueltas más recientes.'),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ telefono: phone, tienda: nombre, incluir_cerrados }) =>
      asStoreMember(phone, nombre, async ({ service, store }) => {
        const r = await loadStoreQueue(service, store.id, { includeClosed: incluir_cerrados });
        return ok({ tienda: store.name, pedidos: r.parts.map(toStoreQueueView), hay_mas: r.truncated, maximo: STORE_QUEUE_MAX });
      })
  );

  server.registerTool(
    'liquidacion_del_tendero',
    {
      title: 'Liquidación del comercio',
      description:
        'Lo que se le paga al comercio de la persona del teléfono: lo vendido (pedidos entregados y pagados del periodo), lo pagado en ' +
        'el periodo, el próximo pago (fecha de la siguiente liquidación, valor y descuentos por devoluciones que asume el comercio) y lo ' +
        'retenido con su razón (sin cuenta verificada, llave Bre-B sin inscribir en el banco, sin el pago de prueba, sin factura, con un caso ' +
        'abierto o aún en el periodo de espera). ' +
        'Al comercio se le paga el valor de sus productos; MercaMesa cobra lo suyo al comprador. `retenciones` es null: el sistema no las calcula.',
      inputSchema: z.object({
        telefono,
        tienda,
        desde: fecha.optional().describe('AAAA-MM-DD. Por defecto, hace 30 días.'),
        hasta: fecha.optional().describe('AAAA-MM-DD. Por defecto, hoy.'),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ telefono: phone, tienda: nombre, desde, hasta }) =>
      asStoreMember(phone, nombre, async ({ service, store }) => {
        const from = desde ?? haceDias(30);
        const to = hasta ?? hoyEnBogota();
        if (from > to) return fail('DATOS_INVALIDOS', '`desde` no puede ser después de `hasta`.');
        const estado = await loadStoreStatement(service, store.id, { from, to });
        return ok({ tienda: store.name, liquidacion: toStatementView(estado) });
      })
  );

  server.registerTool(
    'inventario_del_tendero',
    {
      title: 'Inventario del comercio',
      description:
        'Los productos del comercio de la persona del teléfono, también los que no están publicados, sin precio o sin existencias ' +
        '(buscar_productos solo trae lo publicado). De cada uno: `id` y `codigo` (los que recibe actualizar_precio), nombre, categoría, ' +
        'unidad, precio, precio y mínimo mayorista, existencias, si está publicado y `falta_precio`. Los productos exclusivos de un grupo ' +
        'de comercios le llegan al comercio sin publicar y en $0: con `filtro: "sin_precio"` salen los que esperan precio. ' +
        'Búsqueda tolerante a errores de ortografía. 20 por página.',
      inputSchema: z.object({
        telefono,
        tienda,
        texto: z.string().max(80).optional().describe('Lo que busca el comerciante, por ejemplo "huevo".'),
        filtro: z
          .enum(['todos', 'sin_publicar', 'sin_precio', 'sin_stock'])
          .optional()
          .describe('Por defecto, todos.'),
        pagina,
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ telefono: phone, tienda: nombre, texto, filtro, pagina: page }) =>
      asStoreMember(phone, nombre, async ({ service, store }) => {
        const r = await searchStoreInventory(service, store.id, { text: texto, filter: filtro, page });
        return ok({
          tienda: store.name,
          productos: r.items.map(toInventoryView),
          total: r.total,
          pagina: page ?? 1,
          por_pagina: INVENTORY_PAGE_SIZE,
          // No hubo coincidencias exactas: son los que más se parecen a lo buscado.
          parecidos: r.similar,
        });
      })
  );

  server.registerTool(
    'historial_de_precios',
    {
      title: 'Historial de precios del comercio',
      description:
        'Los cambios de precio y de precio mayorista del comercio de la persona del teléfono, del más nuevo al más viejo: producto, ' +
        'campo, valor de antes y de después, quién lo hizo y desde dónde (`origen`: panel, tabla, whatsapp, reversion o sistema). ' +
        'Por defecto los últimos 30 días; con `producto` (el `id` o el `codigo` de inventario_del_tendero), solo ese producto. ' +
        'Solo lectura: para cambiar un precio está actualizar_precio.',
      inputSchema: z.object({
        telefono,
        tienda,
        producto: z.string().max(80).optional().describe('El `id` o el `codigo` del producto.'),
        desde: fecha.optional().describe('AAAA-MM-DD. Por defecto, hace 30 días.'),
        limite: z.number().int().min(1).max(STORE_PRICE_HISTORY_MAX).optional().describe('Por defecto 50, máximo 100.'),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ telefono: phone, tienda: nombre, producto, desde, limite }) =>
      asStoreMember(phone, nombre, async ({ service, store }) => {
        const since = desde ?? haceDias(30);
        const cambios = await loadStorePriceHistory(service, store.id, { producto, since, limit: limite });
        return ok({ tienda: store.name, desde: since, cambios: cambios.map(toPriceChangeView) });
      })
  );
}
