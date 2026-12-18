-- MIGRAÇÃO 10: funcionário entra com CPF e cria a própria senha no primeiro acesso.
-- Rode DEPOIS das migrações 8 e 9. Seguro de rodar de novo.

-- Confere se o funcionário está cadastrado pela empresa (CPF + nome + data de nascimento)
-- e se ainda não criou acesso. Devolve só true/false, sem revelar dados.
create or replace function verificar_cadastro_funcionario(p_cpf text, p_nome text, p_nascimento date)
returns boolean language sql security definer set search_path = public as $$
  select exists (
    select 1 from funcionarios
     where cpf = regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g')
       and lower(trim(nome)) = lower(trim(coalesce(p_nome, '')))
       and data_nascimento = p_nascimento
       and auth_user_id is null
  );
$$;
grant execute on function verificar_cadastro_funcionario(text, text, date) to anon, authenticated;

-- Depois de criar o acesso, grava o e-mail de contato do funcionário no cadastro
create or replace function completar_meu_cadastro(p_email text)
returns void language sql security definer set search_path = public as $$
  update funcionarios
     set email = lower(trim(p_email))
   where auth_user_id = auth.uid();
$$;
grant execute on function completar_meu_cadastro(text) to authenticated;
