-- =====================================================
-- MIGRAÇÃO 2: corrige funcionário enxergando dados de outros
-- Rode este arquivo UMA vez no SQL Editor do Supabase.
-- =====================================================

-- 1) O funcionário só é "ele mesmo" se o CPF do cadastro for o CPF do login
create or replace function meus_funcionarios() returns setof uuid
language sql security definer stable set search_path = public as $$
  select id from funcionarios
   where auth_user_id = auth.uid()
     and cpf = split_part(auth.jwt() ->> 'email', '@', 1)
$$;

create or replace function minha_empresa_funcionario() returns setof uuid
language sql security definer stable set search_path = public as $$
  select empresa_id from funcionarios
   where auth_user_id = auth.uid()
     and cpf = split_part(auth.jwt() ->> 'email', '@', 1)
$$;

-- 2) Desfaz vínculos antigos, feitos quando o acesso era por e-mail
--    (cadastros ligados a uma conta cujo CPF não é o deles)
update funcionarios f
   set auth_user_id = null
  from auth.users u
 where f.auth_user_id = u.id
   and f.cpf <> split_part(u.email, '@', 1);
