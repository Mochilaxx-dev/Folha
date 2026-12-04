-- =====================================================
-- MIGRAÇÃO 7: funcionário cancela a própria assinatura (com motivo, sem perder o histórico)
-- Rode este arquivo UMA vez no SQL Editor do Supabase.
-- =====================================================

create or replace function cancelar_minha_assinatura(p_contracheque uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from assinaturas a
    where a.contracheque_id = p_contracheque
      and a.funcionario_id in (select meus_funcionarios())
  ) then
    raise exception 'Esta assinatura não é sua';
  end if;

  if length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Informe o motivo do cancelamento';
  end if;

  insert into assinaturas_anuladas
    (contracheque_id, funcionario_id, nome_digitado, sha256_documento, imagem_assinatura, assinado_em, anulada_por, motivo)
  select a.contracheque_id, a.funcionario_id, a.nome_digitado, a.sha256_documento,
         a.imagem_assinatura, a.assinado_em, auth.uid(), 'Cancelada pelo funcionário: ' || trim(p_motivo)
  from assinaturas a
  where a.contracheque_id = p_contracheque;

  delete from assinaturas where contracheque_id = p_contracheque;
end $$;
