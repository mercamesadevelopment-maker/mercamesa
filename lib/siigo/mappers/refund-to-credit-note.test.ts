import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CreditNoteContext } from './refund-to-credit-note';

/**
 * La configuración se lee al importar `config.ts`, así que cada prueba fija las
 * variables y vuelve a importar el mapper.
 */
async function mapper(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return import('./refund-to-credit-note');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

const ctx = (over: Partial<CreditNoteContext> = {}): CreditNoteContext => ({
  pqrsCode: 'PQR-2026-000001',
  orderCode: 'MM-2026-001000',
  siigoInvoiceId: '63f918c2-ca65-4edc-a7db-66bcdd5159fb',
  invoiceRequest: {
    cost_center: 10119,
    items: [
      { code: 'P-1', description: 'Tomate', quantity: 2, price: 5000 },
      { code: 'SRV', description: 'Servicio MercaMesa', quantity: 1, price: 1500 },
    ],
  },
  scope: 'order',
  products: 10000,
  serviceCommission: 0,
  platformCommission: 1500,
  total: 11500,
  items: [],
  deliveryProductCode: 'DOM',
  thirdPartyProductCode: 'PDT',
  platformProductCode: 'SRV',
  ...over,
});

/** Una factura de los dos conceptos: los productos con PDT y «Domicilio». */
const facturaNueva = {
  cost_center: 10119,
  items: [
    { code: 'PDT', description: 'Tomate', quantity: 2, taxed_price: 5000 },
    { code: 'PDT', description: 'Cebolla', quantity: 1.5, taxed_price: 3000 },
    { code: 'DOM-FACTURA', description: 'Domicilio', quantity: 1, taxed_price: 9000 },
  ],
};

describe('buildCreditNotePayload', () => {
  it('sin comprobante configurado no arma nada', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '' });
    expect(() => buildCreditNotePayload(ctx())).toThrow(/SIIGO_NC_DOCUMENT_ID/);
  });

  it('no envía centro de costo: el comprobante de nota crédito de la cuenta no lo maneja', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(ctx());
    expect(p.document.id).toBe(26737);
    expect(p).not.toHaveProperty('cost_center');
  });

  it('lo envía si el comprobante se configura con centro de costo', async () => {
    const { buildCreditNotePayload } = await mapper({
      SIIGO_NC_DOCUMENT_ID: '26737',
      SIIGO_NC_USES_COST_CENTER: 'true',
    });
    expect(buildCreditNotePayload(ctx()).cost_center).toBe(10119);
  });

  it('pedido completo después de cancelar una línea: lo que faltaba, como parcial y cuadrada', async () => {
    // La factura: tomate 10.000 + cebolla 4.500 + domicilio 9.000 = 23.500. Ya se
    // devolvió la cebolla (4.500 con sus gastos, digamos 4.800): falta 18.700.
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(
      ctx({
        invoiceRequest: facturaNueva,
        scope: 'order',
        products: 10000,
        total: 18700,
        items: [{ siigoCode: null, description: 'Tomate', quantity: 2, amount: 10000 }],
      })
    );
    expect(p.reason).toBe('1');
    expect(p.items).toEqual([
      { code: 'PDT', description: 'Tomate', quantity: 2, price: 5000 },
      { code: 'DOM-FACTURA', description: 'Domicilio', quantity: 1, price: 8700 },
    ]);
    expect(p.payments[0].value).toBe(18700);
  });

  it('pedido completo: motivo 2 (anulación), las líneas de la factura y la UUID de la factura', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(ctx());
    expect(p.reason).toBe('2');
    expect(p.invoice).toBe('63f918c2-ca65-4edc-a7db-66bcdd5159fb');
    expect(p.items.map((i) => i.code)).toEqual(['P-1', 'SRV']);
    expect(p.payments[0].value).toBe(11500);
  });

  it('devolución parcial: motivo 1 y el total cuadra', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(
      ctx({
        scope: 'items',
        products: 10000,
        serviceCommission: 0,
        platformCommission: 0,
        total: 5000,
        items: [{ siigoCode: 'P-1', description: 'Tomate', quantity: 1, amount: 5000 }],
      })
    );
    expect(p.reason).toBe('1');
    expect(p.items).toEqual([{ code: 'P-1', description: 'Tomate', quantity: 1, price: 5000 }]);
    expect(p.payments[0].value).toBe(5000);
  });

  it('una factura vieja (código por producto y línea de servicio) no es de productos de terceros', async () => {
    const { isThirdPartyInvoice } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    expect(isThirdPartyInvoice(ctx())).toBe(false);
    expect(isThirdPartyInvoice(ctx({ invoiceRequest: facturaNueva }))).toBe(true);
  });

  it('vieja, parcial con servicio: los productos llevan su parte de la comisión y el servicio va en su línea', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(
      ctx({
        scope: 'items',
        products: 5000,
        serviceCommission: 150,
        platformCommission: 772.5,
        total: 5922.5,
        items: [{ siigoCode: 'P-1', description: 'Tomate', quantity: 1, amount: 5000 }],
      })
    );
    expect(p.items).toEqual([
      { code: 'P-1', description: 'Tomate', quantity: 1, price: 5150 },
      { code: 'SRV', description: 'Servicio MercaMesa', quantity: 1, price: 772.5 },
    ]);
  });

  it('nueva, parcial: los productos con el código de terceros a su valor real y los gastos en «Domicilio»', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(
      ctx({
        invoiceRequest: facturaNueva,
        scope: 'items',
        products: 5000,
        serviceCommission: 150,
        platformCommission: 772.5,
        total: 5922.5,
        items: [{ siigoCode: null, description: 'Tomate', quantity: 1, amount: 5000 }],
      })
    );
    expect(p.items).toEqual([
      { code: 'PDT', description: 'Tomate', quantity: 1, price: 5000 },
      // El código con que la factura llevó «Domicilio», no el de la parametrización de hoy.
      { code: 'DOM-FACTURA', description: 'Domicilio', quantity: 1, price: 922.5 },
    ]);
    expect(p.payments[0].value).toBe(5922.5);
    expect(p.items.some((i) => /Servicio/.test(i.description ?? ''))).toBe(false);
  });

  it('nueva, parcial solo de productos: sin línea de domicilio', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(
      ctx({
        invoiceRequest: facturaNueva,
        scope: 'items',
        total: 4500,
        items: [{ siigoCode: null, description: 'Cebolla', quantity: 1.5, amount: 4500 }],
      })
    );
    expect(p.items).toEqual([{ code: 'PDT', description: 'Cebolla', quantity: 1.5, price: 3000 }]);
  });

  it('nueva, parcial: los centavos del redondeo van a «Domicilio»', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(
      ctx({
        invoiceRequest: facturaNueva,
        scope: 'items',
        total: 1100,
        items: [{ siigoCode: null, description: 'Limón', quantity: 3, amount: 1000 }],
      })
    );
    const suma = p.items.reduce((s, i) => s + i.price * i.quantity, 0);
    expect(Math.round(suma * 100) / 100).toBe(1100);
    expect(p.items[1].description).toBe('Domicilio');
  });

  it('nueva, pedido completo: copia la factura', async () => {
    const { buildCreditNotePayload } = await mapper({ SIIGO_NC_DOCUMENT_ID: '26737' });
    const p = buildCreditNotePayload(ctx({ invoiceRequest: facturaNueva, total: 23500 }));
    expect(p.items.map((i) => [i.code, i.price])).toEqual([['PDT', 5000], ['PDT', 3000], ['DOM-FACTURA', 9000]]);
  });
});
