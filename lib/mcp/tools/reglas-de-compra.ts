import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { loadPurchaseRules, loadStoreMinimumViews } from '@/lib/orders/purchase-rules';
import { failure } from '../buyer';
import { ok } from '../result';

export function registerReglasDeCompra(server: McpServer) {
  server.registerTool(
    'reglas_de_compra',
    {
      title: 'Reglas de compra',
      description:
        'Las reglas para armar un pedido, sin teléfono: el pedido mínimo de MercaMesa (valor y peso; cada comercio puede tener el suyo y se cumple comercio por comercio), cuántos comercios caben en un pedido, que solo se juntan ' +
        'comercios de la misma plaza, el máximo por pedido de las ofertas y, por plaza, cómo sale un pedido de varios comercios. ' +
        'Con `tienda_ids`, también el mínimo de cada uno de esos comercios en pesos y en kilos (`minimos_por_comercio`).',
      inputSchema: z.object({
        plaza: z.string().max(80).optional().describe('Nombre de una plaza para ver solo la suya. Sin él, todas las activas.'),
        tienda_ids: z
          .array(z.string().uuid())
          .max(20)
          .optional()
          .describe('Los tienda_id de buscar_productos de los comercios del carrito, para recibir el pedido mínimo de cada uno.'),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ plaza, tienda_ids }) => {
      try {
        const service = createSupabaseServiceClient() as any;
        const [r, minimos] = await Promise.all([
          loadPurchaseRules(service, plaza),
          tienda_ids?.length ? loadStoreMinimumViews(service, tienda_ids) : Promise.resolve(null),
        ]);
        return ok({
          minimo_de_compra: r.minimumOrder,
          peso_minimo_kg: r.minimumWeightKg,
          regla_del_minimo: r.minimumRule,
          maximo_tiendas_por_pedido: r.maxStoresPerOrder,
          misma_plaza: r.sameMarketplaceOnly,
          ofertas: r.offers,
          plazas: r.marketplaces.map((m) => ({ nombre: m.name, varias_tiendas: m.multiStore, como_sale: m.howItLeaves })),
          ...(minimos
            ? {
                minimos_por_comercio: minimos.map((m) => ({
                  tienda_id: m.storeId,
                  tienda: m.storeName,
                  minimo_de_compra: m.minPrice,
                  peso_minimo_kg: m.minWeightKg,
                  origen_minimo: m.priceSource,
                  origen_peso: m.weightSource,
                })),
              }
            : {}),
        });
      } catch (error) {
        return failure(error);
      }
    }
  );
}
