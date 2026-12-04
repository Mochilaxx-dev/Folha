-- =====================================================
-- MIGRAÇÃO 6: empresa anula assinatura (com motivo, sem perder o histórico)
-- Rode este arquivo UMA vez no SQL Editor do Supabase.
-- =====================================================

-- Histórico das assinaturas anuladas (ninguém lê direto: só pela função)
create table if not exists assinaturas_anuladas (
  id uuid primary key default gen_random_uuid(),
  contracheque_id uuid not null,
  funcionario_id uuid not null,
  nome_digitado text not null,
  sha256_documento text not null,
  imagem_assinatura text,
  assinado_em timestamptz not null,
  anulada_em timestamptz not null default now(),
  anulada_por uuid references auth.users(id),
  motivo text not null
);

alter table assinaturas_anuladas enable row level security;

-- Move a assinatura para o histórico, com motivo, e libera o contracheque para nova assinatura
create or replace function anular_assinatura(p_contracheque uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from contracheques
    where id = p_contracheque and empresa_id in (select minhas_empresas())
  ) then
    raise exception 'Este contracheque não pertence à sua empresa';
  end if;

  if length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Informe o motivo da anulação';
  end if;

  insert into assinaturas_anuladas
    (contracheque_id, funcionario_id, nome_digitado, sha256_documento, imagem_assinatura, assinado_em, anulada_por, motivo)
  select a.contracheque_id, a.funcionario_id, a.nome_digitado, a.sha256_documento,
         a.imagem_assinatura, a.assinado_em, auth.uid(), trim(p_motivo)
  from assinaturas a
  where a.contracheque_id = p_contracheque;

  delete from assinaturas where contracheque_id = p_contracheque;
end $$;
