-- =====================================================
-- MIGRAÇÃO 9: atualização do app Meu DP
--   * login com e-mail real (vínculo pelo CPF guardado na conta, ou pelo e-mail do cadastro)
--   * pedidos do funcionário: férias, atestado e alteração de dados
--   * documentos de RH (aviso de férias, recibo, informe de rendimentos, 13º etc.), com assinatura
--   * tokens de notificação do celular
-- Rode UMA vez no SQL Editor do Supabase, DEPOIS da migração 8.
-- =====================================================

-- ---------- VÍNCULO DA CONTA ----------
-- Antes: liga pelo CPF que estava no e-mail interno (CPF@folha.app).
-- Agora: liga pelo CPF informado no cadastro da conta OU pelo e-mail cadastrado pela empresa.
-- A conta só vira funcionário se ainda não estiver ligada a nenhum cadastro.
create or replace function vincular_meu_acesso() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_cpf text := regexp_replace(coalesce(auth.jwt() -> 'user_metadata' ->> 'cpf', split_part(auth.jwt() ->> 'email', '@', 1), ''), '\D', '', 'g');
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if exists (select 1 from empresas where owner_id = auth.uid()) then return; end if;
  update funcionarios
     set auth_user_id = auth.uid()
   where auth_user_id is null
     and (cpf = v_cpf or lower(email) = v_email);
end $$;

-- ---------- PEDIDOS DO FUNCIONÁRIO ----------
-- tipo: 'ferias' (pede férias), 'atestado' (envia atestado), 'alteracao' (corrige dado do cadastro)
create table if not exists pedidos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  funcionario_id uuid not null references funcionarios(id) on delete cascade,
  tipo text not null check (tipo in ('ferias', 'atestado', 'alteracao')),
  dados jsonb not null default '{}'::jsonb,
  arquivo_path text,
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  motivo_decisao text,
  criado_em timestamptz not null default now(),
  decidido_em timestamptz
);
alter table pedidos enable row level security;

drop policy if exists "empresa: gerencia pedidos" on pedidos;
create policy "empresa: gerencia pedidos" on pedidos for all
  using (empresa_id in (select minhas_empresas()))
  with check (empresa_id in (select minhas_empresas()));

drop policy if exists "funcionario: ve os proprios pedidos" on pedidos;
create policy "funcionario: ve os proprios pedidos" on pedidos for select
  using (funcionario_id in (select meus_funcionarios()));

-- Funcionário só cria pedido pendente para si mesmo, com a empresa dele
drop policy if exists "funcionario: cria pedido" on pedidos;
create policy "funcionario: cria pedido" on pedidos for insert
  with check (
    funcionario_id in (select meus_funcionarios())
    and empresa_id in (select minha_empresa_funcionario())
    and status = 'pendente'
  );

-- A empresa aprova ou recusa. Se aprovar férias, grava as férias no período certo.
create or replace function decidir_pedido(p_id uuid, p_aprovar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  p pedidos%rowtype;
  f funcionarios%rowtype;
  v_inicio date;
  v_anos int;
begin
  select * into p from pedidos where id = p_id;
  if not found or p.empresa_id not in (select minhas_empresas()) then
    raise exception 'Pedido não encontrado';
  end if;
  if p.status <> 'pendente' then
    raise exception 'Este pedido já foi decidido';
  end if;

  if p_aprovar and p.tipo = 'ferias' then
    select * into f from funcionarios where id = p.funcionario_id;
    v_inicio := (p.dados ->> 'inicio')::date;
    if f.data_admissao is null then
      raise exception 'Cadastre a data de admissão do funcionário antes de aprovar férias';
    end if;
    -- período aquisitivo que contém a data de início das férias
    v_anos := greatest(0, extract(year from age(v_inicio, f.data_admissao))::int);
    if f.data_admissao + make_interval(years => v_anos) > v_inicio then
      v_anos := v_anos - 1;
    end if;
    insert into ferias (empresa_id, funcionario_id, aquisitivo_inicio, inicio, dias, observacao)
    values (p.empresa_id, p.funcionario_id, f.data_admissao + make_interval(years => v_anos),
            v_inicio, (p.dados ->> 'dias')::int, 'pedido aprovado pela empresa');
  end if;

  if p_aprovar and p.tipo = 'alteracao' then
    -- Só dados que o funcionário pode corrigir. E-mail e CPF não entram aqui (mudam o login).
    update funcionarios set
      telefone = case when p.dados ->> 'campo' = 'telefone' then p.dados ->> 'valor' else telefone end,
      endereco = case when p.dados ->> 'campo' = 'endereco' then p.dados ->> 'valor' else endereco end
    where id = p.funcionario_id;
  end if;

  update pedidos set
    status = case when p_aprovar then 'aprovado' else 'recusado' end,
    motivo_decisao = p_motivo,
    decidido_em = now()
  where id = p_id;
end $$;

-- ---------- DOCUMENTOS DE RH ----------
-- tipos: aviso_ferias, recibo_ferias (pedem assinatura), informe_rendimentos, decimo_terceiro, carta_admissao, outro
create table if not exists documentos_rh (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  funcionario_id uuid not null references funcionarios(id) on delete cascade,
  tipo text not null check (tipo in ('aviso_ferias', 'recibo_ferias', 'informe_rendimentos', 'decimo_terceiro', 'carta_admissao', 'outro')),
  titulo text not null,
  competencia text,
  arquivo_path text not null,
  sha256 text not null,
  enviado_em timestamptz not null default now(),
  -- assinatura (só para aviso e recibo de férias)
  assinado_em timestamptz,
  nome_assinatura text,
  imagem_assinatura text,
  sha256_assinado text,
  user_agent text
);
alter table documentos_rh enable row level security;

drop policy if exists "empresa: gerencia documentos de RH" on documentos_rh;
create policy "empresa: gerencia documentos de RH" on documentos_rh for all
  using (empresa_id in (select minhas_empresas()))
  with check (empresa_id in (select minhas_empresas()));

drop policy if exists "funcionario: ve os proprios documentos" on documentos_rh;
create policy "funcionario: ve os proprios documentos" on documentos_rh for select
  using (funcionario_id in (select meus_funcionarios()));

-- O funcionário assina um documento seu, uma única vez
create or replace function assinar_documento_rh(p_id uuid, p_nome text, p_imagem text, p_sha256 text, p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
declare d documentos_rh%rowtype;
begin
  select * into d from documentos_rh where id = p_id;
  if not found or d.funcionario_id not in (select meus_funcionarios()) then
    raise exception 'Documento não encontrado';
  end if;
  if d.tipo not in ('aviso_ferias', 'recibo_ferias') then
    raise exception 'Este documento não precisa de assinatura';
  end if;
  if d.assinado_em is not null then
    raise exception 'Este documento já foi assinado';
  end if;
  if p_sha256 <> d.sha256 then
    raise exception 'O arquivo visualizado não confere com o arquivo enviado pela empresa';
  end if;
  update documentos_rh set
    assinado_em = now(), nome_assinatura = p_nome, imagem_assinatura = p_imagem,
    sha256_assinado = p_sha256, user_agent = left(p_user_agent, 300)
  where id = p_id;
end $$;

-- ---------- NOTIFICAÇÕES DO CELULAR ----------
create table if not exists push_tokens (
  token text primary key,
  funcionario_id uuid not null references funcionarios(id) on delete cascade,
  atualizado_em timestamptz not null default now()
);
alter table push_tokens enable row level security;

drop policy if exists "funcionario: ve os proprios tokens" on push_tokens;
create policy "funcionario: ve os proprios tokens" on push_tokens for select
  using (funcionario_id in (select meus_funcionarios()));

create or replace function salvar_push_token(p_token text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from funcionarios where auth_user_id = auth.uid() limit 1;
  if v_id is null then return; end if;
  insert into push_tokens (token, funcionario_id, atualizado_em)
  values (p_token, v_id, now())
  on conflict (token) do update set funcionario_id = excluded.funcionario_id, atualizado_em = now();
end $$;

-- ---------- ARQUIVOS (Storage) ----------
-- documentos-rh/<empresa_id>/<funcionario_id>/arquivo.pdf   (empresa envia, funcionário lê o seu)
-- atestados/<empresa_id>/<funcionario_id>/arquivo.pdf       (funcionário envia, empresa lê)
insert into storage.buckets (id, name, public) values ('documentos-rh', 'documentos-rh', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('atestados', 'atestados', false)
  on conflict (id) do nothing;

drop policy if exists "empresa envia documentos de RH" on storage.objects;
create policy "empresa envia documentos de RH" on storage.objects for insert
  with check (bucket_id = 'documentos-rh' and (storage.foldername(name))[1]::uuid in (select minhas_empresas()));

drop policy if exists "funcionario le os proprios documentos de RH" on storage.objects;
create policy "funcionario le os proprios documentos de RH" on storage.objects for select
  using (bucket_id = 'documentos-rh' and (storage.foldername(name))[2]::uuid in (select meus_funcionarios()));

drop policy if exists "funcionario envia atestado" on storage.objects;
create policy "funcionario envia atestado" on storage.objects for insert
  with check (bucket_id = 'atestados' and (storage.foldername(name))[2]::uuid in (select meus_funcionarios()));

drop policy if exists "empresa le atestados" on storage.objects;
create policy "empresa le atestados" on storage.objects for select
  using (bucket_id = 'atestados' and (storage.foldername(name))[1]::uuid in (select minhas_empresas()));

drop policy if exists "funcionario le os proprios atestados" on storage.objects;
create policy "funcionario le os proprios atestados" on storage.objects for select
  using (bucket_id = 'atestados' and (storage.foldername(name))[2]::uuid in (select meus_funcionarios()));
