-- Inscripción de beneficiarios con llave Bre-B en BBVA.
--
-- Para pagar por llave, BBVA exige que la llave esté inscrita como beneficiario
-- antes de la dispersión. Se inscribe (o se da de baja) con un archivo aparte,
-- «Crear o eliminar beneficiario con llave» (`lib/payouts/bbva-beneficiary-file.ts`).
--
--   * `breb_key_type`: celular o identificación, el «Tipo llave» del archivo. Las
--     cuentas de antes quedan vacías y el código lo deduce (`lib/payouts/breb-key.ts`).
--   * `bank_beneficiary_status`: en qué va la inscripción de la llave en el banco.
--     Una llave verificada y vigente sin estado se trata como «por inscribir».
--   * `bank_beneficiary_files` e `_items`: cada archivo que se generó y qué llaves
--     dio de alta o de baja.

alter table public.store_bank_accounts
  add column breb_key_type text
    constraint store_bank_accounts_breb_key_type_check check (breb_key_type in ('celular', 'identificacion')),
  add column bank_beneficiary_status text
    constraint store_bank_accounts_bank_beneficiary_status_check
    check (bank_beneficiary_status in ('por_inscribir', 'enviada', 'inscrita', 'por_retirar', 'retirada'));

comment on column public.store_bank_accounts.breb_key_type is
  'Tipo de la llave Bre-B: celular o identificacion (el «Tipo llave» del archivo de beneficiarios de BBVA).';
comment on column public.store_bank_accounts.bank_beneficiary_status is
  'Inscripción de la llave como beneficiario en BBVA (lib/payouts/beneficiaries.ts). Solo la cambia el servidor y el disparador.';

create table public.bank_beneficiary_files (
  id uuid primary key default gen_random_uuid(),
  consecutive integer generated always as identity unique,
  file_name text not null,
  file_path text not null,
  status text not null default 'enviado'
    constraint bank_beneficiary_files_status_check check (status in ('enviado', 'inscrito', 'rechazado')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz
);

comment on table public.bank_beneficiary_files is
  'Archivos de inscripción de beneficiarios con llave Bre-B que se subieron (o se van a subir) a BBVA.';

create table public.bank_beneficiary_file_items (
  file_id uuid not null references public.bank_beneficiary_files (id) on delete cascade,
  bank_account_id uuid not null references public.store_bank_accounts (id),
  action text not null constraint bank_beneficiary_file_items_action_check check (action in ('activo', 'inactivo')),
  primary key (file_id, bank_account_id)
);

create index bank_beneficiary_file_items_account_idx on public.bank_beneficiary_file_items (bank_account_id);

alter table public.bank_beneficiary_files enable row level security;
alter table public.bank_beneficiary_file_items enable row level security;

-- Solo lectura para quien administra dispersiones. Escribe el servidor.
create policy bank_beneficiary_files_select on public.bank_beneficiary_files
  for select to authenticated using (public.has_permission('payouts', 'read'));
create policy bank_beneficiary_file_items_select on public.bank_beneficiary_file_items
  for select to authenticated using (public.has_permission('payouts', 'read'));

-- El disparador de las cuentas: el de la corrección (20261206100000) más las
-- reglas de la inscripción.
--   * el estado de la inscripción solo lo cambia el servidor, este disparador o
--     `corregir_cuenta_bancaria` (con `mercamesa.inscripcion_interna`): si el
--     comercio pudiera, marcaría su llave como inscrita y se saltaría el banco;
--   * el tipo de llave se fija al registrar y no se edita;
--   * verificar una llave la deja por inscribir;
--   * cuando el comercio deja de usar una llave que ya se mandó al banco, queda por
--     retirar (se da de baja en el siguiente archivo); si nunca se mandó, no queda nada;
--   * una corrección de MercaMesa con la misma llave hereda la inscripción; con otra
--     llave, queda por inscribir.
create or replace function public.guard_store_bank_account() returns trigger
    language plpgsql security definer
    set search_path to 'public'
    as $$
declare
  puede_verificar boolean;
  es_servidor boolean;
  original public.store_bank_accounts%rowtype;
begin
  puede_verificar := public.has_permission('payouts', 'update');
  es_servidor := coalesce(auth.role(), '') = 'service_role'
    or coalesce(current_setting('mercamesa.inscripcion_interna', true), '') = 'on';

  if tg_op = 'INSERT' then
    if new.payment_method is distinct from 'breb' then
      new.breb_key_type := null;
    end if;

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
      select * into original from public.store_bank_accounts o where o.id = new.corrected_from;
      new.authorization_version := original.authorization_version;
      new.authorization_accepted_at := original.authorization_accepted_at;
      new.status := 'verified';
      new.verified_by := auth.uid();
      new.verified_at := now();
      new.rejection_reason := null;
      new.created_by := auth.uid();
      -- La inscripción la decide `corregir_cuenta_bancaria`, que sabe si la llave cambió.
      new.bank_beneficiary_status := case when new.payment_method = 'breb' then 'por_inscribir' end;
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
    new.bank_beneficiary_status := null;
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

  if not es_servidor and (
       new.bank_beneficiary_status is distinct from old.bank_beneficiary_status
    or new.breb_key_type is distinct from old.breb_key_type
  ) then
    raise exception 'La inscripción de la llave en el banco la lleva Dispersiones'
      using errcode = 'insufficient_privilege';
  end if;

  if new.status = 'verified' and old.status is distinct from 'verified' then
    new.verified_by := auth.uid();
    new.verified_at := now();
    new.rejection_reason := null;
    if new.payment_method = 'breb' and new.is_current and new.bank_beneficiary_status is null then
      new.bank_beneficiary_status := 'por_inscribir';
    end if;
  end if;

  if old.is_current and not new.is_current then
    if old.bank_beneficiary_status in ('enviada', 'inscrita') then
      new.bank_beneficiary_status := 'por_retirar';
    elsif old.bank_beneficiary_status = 'por_inscribir' then
      new.bank_beneficiary_status := null;
    end if;
  end if;

  return new;
end;
$$;

comment on function public.guard_store_bank_account() is
  'Impide que quien propone una cuenta la verifique, que se edite en sitio, que se registre sin aceptar la autorización de pago, que se altere la constancia de una corrección y que alguien distinto del servidor cambie la inscripción de la llave en el banco.';

-- ---------------------------------------------------------------------------
-- Corregir una cuenta con llave: el tipo de llave y la inscripción
-- ---------------------------------------------------------------------------
-- Igual que en 20261206100000, más el tipo de llave. Si la corrección conserva la
-- llave (se arregló el titular, por ejemplo), la nueva hereda la inscripción y la
-- anterior no se da de baja en el banco: es la misma llave.
create or replace function public.corregir_cuenta_bancaria(p_cuenta uuid, p_datos jsonb, p_nota text)
    returns uuid
    language plpgsql security definer
    set search_path to 'public'
    as $$
declare
  original public.store_bank_accounts%rowtype;
  nueva uuid;
  misma_llave boolean;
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

  misma_llave := original.payment_method = 'breb'
    and p_datos ->> 'payment_method' = 'breb'
    and original.breb_key = nullif(p_datos ->> 'breb_key', '')
    and original.bank_beneficiary_status in ('enviada', 'inscrita');

  update public.store_bank_accounts set is_current = false where id = p_cuenta;

  insert into public.store_bank_accounts (
    store_id, payment_method, breb_key, breb_key_type, bank_code, account_kind, account_number, bbva_office_code,
    holder_document_type, holder_document_number, holder_document_dv, holder_name, holder_address, holder_email,
    corrected_from, correction_note
  ) values (
    original.store_id,
    p_datos ->> 'payment_method',
    nullif(p_datos ->> 'breb_key', ''),
    coalesce(nullif(p_datos ->> 'breb_key_type', ''), original.breb_key_type),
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

  if misma_llave then
    perform set_config('mercamesa.inscripcion_interna', 'on', true);
    update public.store_bank_accounts set bank_beneficiary_status = original.bank_beneficiary_status where id = nueva;
    update public.store_bank_accounts set bank_beneficiary_status = null where id = p_cuenta;
    perform set_config('mercamesa.inscripcion_interna', '', true);
  end if;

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
  'MercaMesa corrige un dato de la cuenta vigente de un comercio: fila nueva verificada, la anterior deja de ser vigente y los borradores pasan a la nueva. Con la misma llave Bre-B, la nueva hereda la inscripción en el banco.';

revoke all on function public.corregir_cuenta_bancaria(uuid, jsonb, text) from public, anon;
grant execute on function public.corregir_cuenta_bancaria(uuid, jsonb, text) to authenticated;
