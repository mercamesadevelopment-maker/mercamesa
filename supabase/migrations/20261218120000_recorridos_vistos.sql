-- Recorridos guiados (onboarding): qué ha visto cada persona, para no repetírselos
-- en otro dispositivo. Son las claves de `lib/onboarding/tours.ts`. Lo escribe el
-- propio usuario por `POST /api/profile/onboarding` con su sesión: la política
-- `profiles_update_own` ya lo deja tocar solo su fila.
alter table public.profiles
  add column if not exists onboarding_seen text[] not null default '{}';

comment on column public.profiles.onboarding_seen is
  'Claves de los recorridos guiados ya vistos (lib/onboarding/tours.ts).';
