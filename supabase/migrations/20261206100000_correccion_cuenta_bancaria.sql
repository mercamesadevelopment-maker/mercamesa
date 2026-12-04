-- Corregir una cuenta bancaria verificada, o pedirle al comercio que la corrija.
--
-- Cuando después de verificada aparece un dato malo (un dígito del número, el
-- nombre del titular), MercaMesa puede:
-- - corregirlo contra el certificado bancario: `corregir_cuenta_bancaria`;
-- - pedírselo al comercio: la cuenta pasa a `rejected` con el motivo (ya se
--   podía) y los pagos se detienen hasta que registre la corregida.
--
-- La corrección es una fila nueva, no una edición: `payout_items.bank_account_id`
-- apunta a la cuenta a la que se pagó, y editarla en sitio reescribiría el
-- historial de dispersiones ya pagadas.

alter table public.store_bank_accounts
  add column corrected_from uuid
    constraint store_bank_accounts_corrected_from_fkey references public.store_bank_accounts (id),
  add column correction_note text,
  add constraint store_bank_accounts_correccion_con_nota
    check (corrected_from is null or nullif(btrim(correction_note), '') is not null);

comment on column public.store_bank_accounts.corrected_from is
  'La cuenta que esta corrige: MercaMesa arregló un dato contra el certificado bancario. Null si la registró el comercio.';
comment on column public.store_bank_accounts.correction_note is
  'Qué se corrigió y contra qué documento. Obligatoria con corrected_from.';

-- El disparador de siempre, con la corrección: con `corrected_from` y permiso de
-- dispersiones la fila nace verificada por quien corrige y con la autorización
-- que el comercio aceptó en la original.
create or replace function public.guard_store_bank_account() returns trigger
    language plpgsql security definer
    set search_path to 'public'
    as $$
declare
  puede_verificar boolean;
begin
  puede_verificar := public.has_permission('payouts', 'update');

  if tg_op = 'INSERT' then
    -- Corrección de MercaMesa (`corregir_cuenta_bancaria`): la misma cuenta del
    -- comercio con un dato arreglado contra su certificado. La verifica quien la
    -- corrige y conserva la autorización que el comercio aceptó.
    if new.corrected_from is not null then
      if not puede_verificar then
        raise exception 'Solo quien administra dispersiones puede corregir una cuenta bancaria'
          using errcode = 'insufficient_privilege';
      end if;
      if nullif(trim(new.correction_note), '') is null then
        raise exception 'Escribe qué se corrigió en la cuenta'
          using errcode = 'check_violation';
      end if;
      select o.authorization_version, o.authorization_accepted_at
        into new.authorization_version, new.authorization_accepted_at
        from public.store_bank_accounts o
       where o.id = new.corrected_from;
      new.status := 'verified';
      new.verified_by := auth.uid();
      new.verified_at := now();
      new.rejection_reason := null;
      new.created_by := auth.uid();
      return new;
    end if;

    if nullif(trim(new.authorization_version), '') is null then
      raise exception 'Hay que aceptar la autorización de pago para registrar la cuenta'
        using errcode = 'check_violation';
    end if;
    new.authorization_accepted_at := now();
    new.status := 'pending';
    new.verified_by := null;
    new.verified_at := null;
    new.rejection_reason := null;
    new.created_by := auth.uid();
    return new;
  end if;

  if new.corrected_from is distinct from old.corrected_from
    or new.correction_note is distinct from old.correction_note then
    raise exception 'La constancia de una corrección no se cambia'
      using errcode = 'insufficient_privilege';
  end if;

  if new.authorization_version is distinct from old.authorization_version
    or new.authorization_accepted_at is distinct from old.authorization_accepted_at then
    raise exception 'La autorización aceptada no se cambia: registra una cuenta nueva'
      using errcode = 'insufficient_privilege';
  end if;

  if new.status is distinct from old.status and not puede_verificar then
    raise exception 'Solo quien administra dispersiones puede verificar una cuenta bancaria'
      using errcode = 'insufficient_privilege';
  end if;

  if not puede_verificar and (
       new.payment_method is distinct from old.payment_method
    or new.breb_key is distinct from old.breb_key
    or new.bank_code is distinct from old.bank_code
    or new.account_number is distinct from old.account_number
    or new.account_kind is distinct from old.account_kind
    or new.bbva_office_code is distinct from old.bbva_office_code
    or new.holder_document_number is distinct from old.holder_document_number
    or new.holder_document_type is distinct from old.holder_document_type
    or new.holder_name is distinct from old.holder_name
  ) then
    raise exception 'Los datos de una cuenta no se editan: registra una cuenta nueva'
      using errcode = 'insufficient_privilege';
  end if;

  if new.status = 'verified' and old.status is distinct from 'verified' then
    new.verified_by := auth.uid();
    new.verified_at := now();
    new.rejection_reason := null;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Corregir: baja la vigente, inserta la corregida y pasa a ella los borradores
-- ---------------------------------------------------------------------------
-- Todo en una transacción. Las liquidaciones aprobadas no se tocan: ya salieron
-- con la cuenta que tenían. Los borradores sí, para que el archivo salga con el
-- dato bueno. Los datos ya vienen validados por la aplicación
-- (`lib/payouts/bank-account-rules.ts`); los `check` de la tabla son la red.
create or replace function public.corregir_cuenta_bancaria(p_cuenta uuid, p_datos jsonb, p_nota text)
    returns uuid
    language plpgsql security definer
    set search_path to 'public'
    as $$
declare
  original public.store_bank_accounts%rowtype;
  nueva uuid;
begin
  if not public.has_permission('payouts', 'update') then
    raise exception 'Solo quien administra dispersiones puede corregir una cuenta bancaria'
      using errcode = 'insufficient_privilege';
  end if;

  select * into original from public.store_bank_accounts where id = p_cuenta for update;
  if not found then
    raise exception 'La cuenta no existe' using errcode = 'no_data_found';
  end if;
  if not original.is_current then
    raise exception 'Esta cuenta ya no es la vigente del comercio' using errcode = 'check_violation';
  end if;

  update public.store_bank_accounts set is_current = false where id = p_cuenta;

  insert into public.store_bank_accounts (
    store_id, payment_method, breb_key, bank_code, account_kind, account_number, bbva_office_code,
    holder_document_type, holder_document_number, holder_document_dv, holder_name, holder_address, holder_email,
    corrected_from, correction_note
  ) values (
    original.store_id,
    p_datos ->> 'payment_method',
    nullif(p_datos ->> 'breb_key', ''),
    nullif(p_datos ->> 'bank_code', ''),
    nullif(p_datos ->> 'account_kind', ''),
    nullif(p_datos ->> 'account_number', ''),
    nullif(p_datos ->> 'bbva_office_code', ''),
    p_datos ->> 'holder_document_type',
    p_datos ->> 'holder_document_number',
    coalesce(nullif(p_datos ->> 'holder_document_dv', ''), '0'),
    p_datos ->> 'holder_name',
    p_datos ->> 'holder_address',
    nullif(p_datos ->> 'holder_email', ''),
    p_cuenta,
    btrim(p_nota)
  ) returning id into nueva;

  update public.payout_items pi
     set bank_account_id = nueva
    from public.payouts p
   where p.id = pi.payout_id
     and p.status = 'draft'
     and pi.bank_account_id = p_cuenta;

  return nueva;
end;
$$;

comment on function public.corregir_cuenta_bancaria(uuid, jsonb, text) is
  'MercaMesa corrige un dato de la cuenta vigente de un comercio: fila nueva verificada, la anterior deja de ser vigente y los borradores pasan a la nueva.';

revoke all on function public.corregir_cuenta_bancaria(uuid, jsonb, text) from public, anon;
grant execute on function public.corregir_cuenta_bancaria(uuid, jsonb, text) to authenticated;
