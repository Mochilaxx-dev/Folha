-- =====================================================
-- MIGRAÇÃO: login por CPF + matrícula e função
-- Rode este arquivo UMA vez no SQL Editor do Supabase.
-- =====================================================

-- Novas colunas e e-mail opcional (o login agora é pelo CPF)
alter table funcionarios add column if not exists matricula text;
alter table funcionarios add column if not exists funcao text;
alter table funcionarios alter column email drop not null;

-- Liga a conta ao cadastro pelo CPF (o e-mail interno é "CPF@folha.app")
create or replace function vincular_meu_acesso() returns void
language sql security definer set search_path = public as $$
  update funcionarios
     set auth_user_id = auth.uid()
   where cpf = split_part(auth.jwt() ->> 'email', '@', 1)
     and auth_user_id is null
     and not exists (select 1 from empresas where owner_id = auth.uid())
$$;
