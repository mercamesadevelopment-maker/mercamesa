import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseBankAccountInput } from '@/lib/payouts/bank-account-rules';
import { PAYOUT_AUTHORIZATION_VERSION } from '@/lib/payouts/authorization';
import { estadoInscripcion } from '@/lib/payouts/breb-key';

/**
 * A dónde se le paga a una tienda: una cuenta bancaria o una llave Bre-B. La
 * propone el tendero.
 *
 * Todo pasa por RLS y por el disparador `guard_store_bank_account`, no por
 * comprobaciones acá: la política deja escribir a los miembros de la tienda, y
 * el disparador obliga a que la cuenta nazca en `pending` y a que nadie edite en
 * sitio los datos de una ya registrada. Así la regla vale también si alguien
 * escribe contra la base directamente.
 */

/** Las columnas que devuelve la API; la misma lista en el GET y en el POST. */
const COLUMNAS = `id, payment_method, breb_key, breb_key_type, bank_beneficiary_status, is_current,
         bank_code, account_kind, account_number, bbva_office_code,
         holder_document_type, holder_document_number, holder_document_dv,
         holder_name, holder_address, holder_email,
         status, rejection_reason, verified_at, created_at,
         authorization_version, authorization_accepted_at, correction_note,
         banks ( name )`;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    // Sin filtro por permiso: la política de `store_bank_accounts` ya limita las
    // filas a las tiendas de las que es miembro.
    const { data, error } = await supabase
      .from('store_bank_accounts')
      .select(COLUMNAS)
      .eq('store_id', id)
      .eq('is_current', true)
      .maybeSingle();

    if (error) {
      console.error('bank-account: no se pudo leer', error);
      return NextResponse.json({ error: 'No se pudo cargar la cuenta.' }, { status: 500 });
    }

    return NextResponse.json({ data: data ? aCamello(data) : null }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const body = await request.json().catch(() => ({}));

    const leida = parseBankAccountInput(body);
    if ('error' in leida) return NextResponse.json({ error: leida.error }, { status: 400 });

    // Va de última para que, si falta algo más, el tendero lo corrija antes de
    // aceptar. La base también la exige (`guard_store_bank_account`).
    if (body.acceptAuthorization !== true) {
      return NextResponse.json(
        { error: 'Para registrar la cuenta, lee y acepta la autorización de pago.' },
        { status: 400 }
      );
    }

    // La anterior se baja primero. Si el insert fallara después, la tienda se
    // quedaría sin cuenta vigente y la siguiente dispersión la dejaría fuera —
    // molesto, pero visible y con arreglo; al revés quedarían dos vigentes y el
    // índice único lo rechazaría de todos modos.
    const { error: bajaError } = await supabase
      .from('store_bank_accounts')
      .update({ is_current: false })
      .eq('store_id', id)
      .eq('is_current', true);

    if (bajaError) {
      console.error('bank-account: no se pudo bajar la anterior', bajaError);
      return NextResponse.json({ error: 'No se pudo registrar la cuenta.' }, { status: 500 });
    }

    // `status`, `verified_*` y `created_by` los fija el disparador: mandarlos
    // desde acá no serviría de nada, y por eso ni se leen del cuerpo.
    const { data, error } = await supabase
      .from('store_bank_accounts')
      .insert({
        store_id: id,
        ...leida.data,
        // La fecha de aceptación la pone el disparador con la hora del servidor.
        authorization_version: PAYOUT_AUTHORIZATION_VERSION,
      })
      .select(COLUMNAS)
      .single();

    if (error) {
      console.error('bank-account: no se pudo crear', error);
      return NextResponse.json(
        { error: 'No se pudo registrar la cuenta. Revisa los datos e intenta de nuevo.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ data: aCamello(data) }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function aCamello(row: any) {
  return {
    id: row.id,
    paymentMethod: row.payment_method,
    brebKey: row.breb_key,
    brebKeyType: row.breb_key_type,
    /** En qué va la inscripción de la llave como beneficiario en BBVA. */
    bankBeneficiaryStatus: estadoInscripcion({
      paymentMethod: row.payment_method,
      status: row.status,
      isCurrent: row.is_current,
      bankBeneficiaryStatus: row.bank_beneficiary_status,
    }),
    bankCode: row.bank_code,
    bankName: row.banks?.name ?? null,
    accountKind: row.account_kind,
    accountNumber: row.account_number,
    bbvaOfficeCode: row.bbva_office_code,
    holderDocumentType: row.holder_document_type,
    holderDocumentNumber: row.holder_document_number,
    holderDocumentDv: row.holder_document_dv,
    holderName: row.holder_name,
    holderAddress: row.holder_address,
    holderEmail: row.holder_email,
    status: row.status,
    rejectionReason: row.rejection_reason,
    verifiedAt: row.verified_at,
    createdAt: row.created_at,
    authorizationAcceptedAt: row.authorization_accepted_at,
    correctionNote: row.correction_note ?? null,
  };
}
