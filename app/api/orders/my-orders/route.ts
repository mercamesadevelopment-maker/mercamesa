import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { INVOICE_LINK_COLUMNS, invoiceLinkFor, type SiigoInvoiceRow } from '@/lib/siigo/invoice-link';
import { withItemImages } from '@/lib/orders/item-image';
import { loadOrderItemImages } from '@/lib/orders/load-item-images';
import { loadAddressChangeWindow } from '@/lib/orders/address-change-settings';
import { cierreDeVentana } from '@/lib/orders/address-change-rules';
import { buyerCancelOptions, canEditUnpaid, type CancelableOrder } from '@/lib/orders/cancel-part-rules';
import { orderCodeSearchTerm } from '@/lib/orders/order-code';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '10');
    const storeId = searchParams.get('store_id');
    const status = searchParams.get('status');
    const q = orderCodeSearchTerm(searchParams.get('q'));

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    // La vista se lee con el cliente de servicio, siempre filtrada por el
    // comprador de la sesión. Una sesión no la consulta directo: la vista une
    // tiendas y productos, y con la RLS de esas tablas un pedido de una tienda o
    // un producto ya desactivados desaparecería del historial.
    const service = createSupabaseServiceClient();
    let query = service
      .from('orders_detail_view')
      .select('*', { count: 'exact' })
      .eq('buyer_id', user.id);

    if (storeId) query = query.eq('store_id', storeId);
    if (status) query = query.eq('status', status as any);
    // Por número: el de la parte (MM-…-2) o el del pedido. `q` ya viene sin
    // comas ni paréntesis, así que no rompe el filtro `or`.
    if (q) query = query.or(`order_code.ilike.%${q}%,parent_code.ilike.%${q}%`);

    // El más reciente arriba, y las partes de un mismo pedido seguidas y en
    // orden (-1, -2, -3): sin el segundo criterio salían en cualquier orden.
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .order('split_index', { ascending: true })
      .range(from, to);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // La factura de cada pedido de la página, en una sola consulta. Los ids ya
    // son solo del comprador de la sesión.
    const orderIds = [...new Set((data ?? []).map((o) => o.order_id).filter((id): id is string => !!id))];
    const { data: invoices, error: invoicesError } = orderIds.length
      ? await service.from('siigo_invoices').select(INVOICE_LINK_COLUMNS).in('order_id', orderIds)
      : { data: [], error: null };
    if (invoicesError) {
      return NextResponse.json({ error: invoicesError.message }, { status: 400 });
    }
    const invoiceByOrder = new Map((invoices as SiigoInvoiceRow[]).map((i) => [i.order_id, i]));

    // La foto de cada producto, que la vista no trae.
    const imageByProduct = await loadOrderItemImages(service, (data ?? []).flatMap((o) => (o.products as any[]) ?? []));

    // Hasta cuándo se puede cambiar la dirección de cada pedido pagado: la
    // tarjeta muestra «Cambiar» solo dentro de ese tiempo.
    // Con las partes de cada pedido, para saber qué se puede cancelar.
    // Y si tiene un pago abierto en la pasarela: entonces no se modifica.
    const [{ data: pagos }, ventanaMin, { data: enCurso }] = await Promise.all([
      orderIds.length
        ? service
            .from('orders')
            .select(
              'id, paid_at, payment_status, delivery_address_id, bay_ready_at, store_orders ( id, status, collected_at, bay_received_at )'
            )
            .in('id', orderIds)
        : Promise.resolve({ data: [] as any[] }),
      loadAddressChangeWindow(service as any),
      orderIds.length
        ? service.from('payments').select('order_id').in('order_id', orderIds).eq('status', 'processing')
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const conPagoEnCurso = new Set((enCurso ?? []).map((p: any) => p.order_id as string));
    const pedidoPorId = new Map((pagos ?? []).map((p: any) => [p.id, p]));
    const parte = (so: any) => ({ status: so.status, leftStore: !!(so.collected_at || so.bay_received_at) });
    const estadoDe = (orderId: string | null): CancelableOrder | null => {
      const p: any = orderId ? pedidoPorId.get(orderId) : null;
      if (!p) return null;
      return { paymentStatus: p.payment_status, bayReady: !!p.bay_ready_at, parts: (p.store_orders ?? []).map(parte) };
    };
    const opcionesDeCancelar = (orderId: string | null, storeOrderId: string | null) => {
      const pedido = estadoDe(orderId);
      if (!pedido) return { part: false, whole: false };
      const esta = (pedidoPorId.get(orderId!)?.store_orders ?? []).find((so: any) => so.id === storeOrderId);
      return buyerCancelOptions(pedido, esta ? parte(esta) : null);
    };
    const sePuedeModificar = (orderId: string | null) => {
      const pedido = estadoDe(orderId);
      return !!pedido && canEditUnpaid(pedido, conPagoEnCurso.has(orderId!));
    };
    const cierrePorPedido = new Map(
      (pagos ?? []).map((p: any) => [
        p.id,
        cierreDeVentana(
          { paidAt: p.paid_at, deliveryAddressId: p.delivery_address_id, paymentStatus: p.payment_status },
          ventanaMin
        ),
      ])
    );

    const total = count || 0;
    const totalPages = Math.ceil(total / limit);

    return NextResponse.json({
      data: (data ?? []).map((o) => ({
        ...o,
        products: withItemImages(o.products as any[], imageByProduct),
        invoice: invoiceLinkFor(o.order_id ? invoiceByOrder.get(o.order_id) : null, 'buyer'),
        address_change_until: (o.order_id && cierrePorPedido.get(o.order_id)) || null,
        cancel_options: opcionesDeCancelar(o.order_id, o.store_order_id),
        edit_unpaid: sePuedeModificar(o.order_id),
        payment_in_process: !!o.order_id && conPagoEnCurso.has(o.order_id),
      })),
      meta: {
        total,
        page,
        pageSize: limit,
        totalPages
      }
    }, { status: 200 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
