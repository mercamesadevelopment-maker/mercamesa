import type { SupabaseClient } from '@supabase/supabase-js';
import { SIIGO_MAX_INVOICE_ATTEMPTS, SIIGO_STAMP_SEND } from '@/lib/siigo/config';
import { createInvoice } from '@/lib/siigo/services/invoice.service';
import { ensureCustomer } from '@/lib/siigo/services/customer.service';
import { SiigoDataError } from '@/lib/siigo/mappers/order-to-invoice';
import {
  addressChangeIdempotencyKey,
  buildAddressChangeInvoicePayload,
  loadAddressChangeInvoiceContext,
} from '@/lib/siigo/mappers/address-change-to-invoice';

/**
 * Emite las facturas de las diferencias de domicilio por cambio de dirección
 * (`siigo_address_change_invoices`, que llena `enqueue_siigo_invoice` al
 * aprobarse el pago). Mismo manejo de reintentos que las facturas de pedidos.
 */
export async function processAddressChangeInvoices(supabase: SupabaseClient<any>, limit: number) {
  const { data: pendientes, error } = await supabase
    .from('siigo_address_change_invoices')
    .select('id, address_change_id, attempts')
    .eq('status', 'pending')
    .lt('attempts', SIIGO_MAX_INVOICE_ATTEMPTS)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);

  const results: { address_change_id: string; status: string; message?: string }[] = [];
  for (const row of pendientes ?? []) {
    try {
      const ctx = await loadAddressChangeInvoiceContext(supabase, row.address_change_id);
      await ensureCustomer(ctx.buyer);
      const payload = buildAddressChangeInvoicePayload(ctx);
      const invoice = await createInvoice(payload, addressChangeIdempotencyKey(ctx.orderCode, ctx.changeId));

      await supabase
        .from('siigo_address_change_invoices')
        .update({
          status: 'sent',
          siigo_invoice_id: invoice.id,
          siigo_number: invoice.number != null ? String(invoice.number) : null,
          stamped: SIIGO_STAMP_SEND,
          attempts: row.attempts + 1,
          last_error: null,
          request_payload: payload as any,
          response_payload: invoice as any,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      results.push({ address_change_id: row.address_change_id, status: 'sent' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const attempts = row.attempts + 1;
      const isDataError = err instanceof SiigoDataError;
      await supabase
        .from('siigo_address_change_invoices')
        .update({
          status: isDataError || attempts >= SIIGO_MAX_INVOICE_ATTEMPTS ? 'failed' : 'pending',
          attempts: isDataError ? SIIGO_MAX_INVOICE_ATTEMPTS : attempts,
          last_error: message.slice(0, 2000),
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
      results.push({ address_change_id: row.address_change_id, status: 'failed', message });
      console.error(`Error facturando el cambio de dirección ${row.address_change_id}:`, message);
    }
  }
  return results;
}
