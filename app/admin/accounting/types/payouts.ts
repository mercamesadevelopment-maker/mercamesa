/** Los tipos de la pantalla de dispersiones. */

import type { LlaveEnInscripcion } from '@/lib/payouts/beneficiaries';

export type EstadoPayout = 'draft' | 'approved' | 'cancelled';

export interface Payout {
  id: string;
  consecutive: number;
  /** `test`: dispersión de prueba, una línea pequeña por cuenta sin validar. */
  kind: 'regular' | 'test';
  fileName: string | null;
  status: EstadoPayout;
  scheduledFor: string;
  totalAmount: number;
  itemsCount: number;
  hasFile: boolean;
  generatedAt: string | null;
  approvedAt: string | null;
  cancelledAt: string | null;
  generatedByName: string | null;
  approvedByName: string | null;
  /** Si el archivo se volvió a generar después de aprobarla, y quién. */
  regeneratedAt?: string | null;
  regeneratedByName?: string | null;
  notes: string | null;
}

export interface PedidoDeTienda {
  id: string;
  code: string | null;
  amount: number;
  /** Línea negativa: un descuento por una devolución, rotulado con su pedido. */
  isCharge?: boolean;
  /** De quién es el pedido: el concepto por el que se le paga a la tienda. */
  buyerName?: string | null;
  orderedAt?: string | null;
  /** Cuándo MercaMesa la marcó como pagada por el banco. */
  paidAt?: string | null;
  /** Pago de prueba a la cuenta, sin pedido. */
  isTest?: boolean;
  /** El pago de prueba no llegó: se le pidió al comercio corregir la cuenta. */
  failedAt?: string | null;
}

export interface TiendaEnPayout {
  storeId: string;
  storeName: string;
  holderName: string | null;
  paymentMethod: 'account' | 'breb';
  bankCode: string | null;
  accountKind: 'checking' | 'savings' | null;
  /** Solo los últimos cuatro de la cuenta o de la llave: para revisar no hace
   *  falta el dato completo. */
  accountLast4: string;
  amount: number;
  orders: PedidoDeTienda[];
}

export interface PayoutDetalle extends Payout {
  stores: TiendaEnPayout[];
}

export interface Descartado {
  storeOrderId: string;
  storeOrderCode: string | null;
  storeName: string;
  amount: number;
  reason: string;
  reasonLabel: string;
}

export interface Elegibles {
  total: number;
  ordersCount: number;
  /** `amount` es el neto; `charges`, lo descontado por devoluciones que la tienda asumió. */
  stores: { storeId: string; storeName: string; orders: number; amount: number; charges: number }[];
  discarded: Descartado[];
  holdDays: number;
}

export interface CuentaBancaria {
  id: string;
  storeId: string;
  storeName: string;
  /** Cuenta bancaria o llave Bre-B: la tienda elige una. */
  paymentMethod: 'account' | 'breb';
  brebKey: string | null;
  /** La inscripción de la llave en BBVA (Beneficiarios Bre-B); null en una cuenta bancaria. */
  bankBeneficiaryStatus: LlaveEnInscripcion['status'] | null;
  bankCode: string | null;
  bankName: string | null;
  accountKind: 'checking' | 'savings' | null;
  accountNumber: string | null;
  bbvaOfficeCode: string | null;
  holderDocumentType: string;
  holderDocumentNumber: string;
  holderDocumentDv: string;
  holderName: string;
  holderAddress: string;
  holderEmail: string | null;
  status: 'pending' | 'verified' | 'rejected';
  rejectionReason: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
  createdAt: string;
  /** Null en las cuentas registradas antes de existir la autorización de pago. */
  authorizationAcceptedAt: string | null;
  /** Si MercaMesa la corrigió: la cuenta que reemplaza y qué se corrigió. */
  correctedFrom: string | null;
  correctionNote: string | null;
}

/** En el formato por líneas el archivo no lleva datos del ordenante: solo el
 *  concepto de pago de cada línea y la regla de días de espera. */
export interface ParametrosDispersion {
  id: string;
  paymentConcept: string;
  holdDays: number;
  /** Cuánto se envía en un pago de prueba a una cuenta sin validar. */
  testAmount: number;
  notes: string | null;
  createdAt: string;
  changedByName: string | null;
}

/** El pago de prueba de una cuenta verificada (`lib/payouts/payment-test-rules.ts`). */
export interface CuentaConPrueba {
  bankAccountId: string;
  storeId: string;
  storeName: string;
  estado: 'validada' | 'pendiente' | 'fallida' | 'sin_prueba';
  /** Una cuenta bancaria siempre; una llave Bre-B, solo si BBVA ya la inscribió. */
  llaveInscrita: boolean;
}

export interface EstadoDePruebas {
  accounts: CuentaConPrueba[];
  /** Cuánto se envía en cada pago de prueba. */
  amount: number;
}

export interface Banco {
  code: string;
  name: string;
  isActive: boolean;
}

/** La inscripción de llaves Bre-B en BBVA: los tipos salen de donde se arman. */
export type {
  LlaveEnInscripcion,
  ArchivoBeneficiarios,
  ResumenBeneficiarios,
} from '@/lib/payouts/beneficiaries';
