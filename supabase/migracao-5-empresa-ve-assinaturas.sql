-- =====================================================
-- MIGRAÇÃO 5: empresa passa a enxergar as assinaturas dos seus contracheques
-- Rode este arquivo UMA vez no SQL Editor do Supabase.
-- =====================================================

-- Lista os contracheques da empresa logada (função com permissão própria, sem risco de bloqueio)
create or replace function contracheques_da_minha_empresa() returns setof uuid
language sql security definer stable set search_path = public as $$
  select c.id from contracheques c where c.empresa_id in (select minhas_empresas())
$$;

drop policy if exists "empresa: ve as assinaturas da sua empresa" on assinaturas;

create policy "empresa: ve as assinaturas da sua empresa" on assinaturas for select
  using (contracheque_id in (select contracheques_da_minha_empresa()));
