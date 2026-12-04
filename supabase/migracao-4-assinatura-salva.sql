-- =====================================================
-- MIGRAÇÃO 4: assinatura salva do funcionário
-- Rode este arquivo UMA vez no SQL Editor do Supabase.
-- =====================================================

alter table funcionarios add column if not exists assinatura_salva text;

-- Só o próprio funcionário consegue salvar a própria assinatura
create or replace function salvar_minha_assinatura(p_imagem text) returns void
language sql security definer set search_path = public as $$
  update funcionarios
     set assinatura_salva = p_imagem
   where auth_user_id = auth.uid()
     and cpf = split_part(auth.jwt() ->> 'email', '@', 1)
$$;
