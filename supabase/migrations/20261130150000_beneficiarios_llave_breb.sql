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

-- El disparador de las cuentas, con las reglas de la inscripción:
--   * el estado de la inscripción solo lo cambia el servidor (o este disparador):
--     si el tendero pudiera, marcaría su llave como inscrita y se saltaría el banco;
--   * el tipo de llave se fija al registrar y no se edita;
--   * verificar una llave la deja por inscribir;
--   * cuando la tienda deja de usar una llave que ya se mandó al banco, queda por
--     retirar (se da de baja en el siguiente archivo); si nunca se mandó, no queda nada.
create or replace function public.guard_store_bank_account() returns trigger
    language plpgsql security definer
    set search_path to 'public'
    as $$
declare
  puede_verificar boolean;
  es_servidor boolean;
begin
  puede_verificar := public.has_permission('payouts', 'update');
  es_servidor := coalesce(auth.role(), '') = 'service_role';

  if tg_op = 'INSERT' then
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
    if new.payment_method is distinct from 'breb' then
      new.breb_key_type := null;
    end if;
    return new;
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
    if new.payment_method = 'breb' and new.is_current then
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
  'Impide que quien propone una cuenta la verifique, que se edite en sitio, que se registre sin aceptar la autorización de pago y que alguien distinto del servidor cambie la inscripción de la llave en el banco.';
