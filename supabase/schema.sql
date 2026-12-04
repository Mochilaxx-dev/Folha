-- =====================================================
-- FOLHA: banco de dados (Supabase)
-- Rode este arquivo inteiro no SQL Editor do Supabase.
-- =====================================================

-- ---------- TABELAS ----------

create table if not exists empresas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  nome text not null,
  cnpj text not null,
  criado_em timestamptz not null default now()
);

create table if not exists funcionarios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete set null,
  nome text not null,
  cpf text not null,
  email text not null,
  unique (empresa_id, cpf)
);

create table if not exists contracheques (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  funcionario_id uuid not null references funcionarios(id) on delete cascade,
  competencia text not null check (competencia ~ '^[0-9]{4}-[0-9]{2}$'),
  arquivo_path text not null,
  sha256 text not null,
  enviado_em timestamptz not null default now()
);

-- restrict: um contracheque já assinado não pode ser apagado (integridade)
create table if not exists assinaturas (
  id uuid primary key default gen_random_uuid(),
  contracheque_id uuid not null unique references contracheques(id) on delete restrict,
  funcionario_id uuid not null references funcionarios(id) on delete cascade,
  nome_digitado text not null,
  sha256_documento text not null,
  user_agent text,
  assinado_em timestamptz not null default now()
);

-- ---------- FUNÇÕES AUXILIARES (evitam recursão nas políticas) ----------

create or replace function minhas_empresas() returns setof uuid
language sql security definer stable set search_path = public as $$
  select id from empresas where owner_id = auth.uid()
$$;

create or replace function minha_empresa_funcionario() returns setof uuid
language sql security definer stable set search_path = public as $$
  select empresa_id from funcionarios where auth_user_id = auth.uid()
$$;

create or replace function meus_funcionarios() returns setof uuid
language sql security definer stable set search_path = public as $$
  select id from funcionarios where auth_user_id = auth.uid()
$$;

-- Chamada pelo app do funcionário no login: liga o login ao cadastro feito pela empresa (pelo e-mail)
-- Uma conta de EMPRESA nunca pode virar conta de FUNCIONÁRIO (logins separados)
create or replace function vincular_meu_acesso() returns void
language sql security definer set search_path = public as $$
  update funcionarios
     set auth_user_id = auth.uid()
   where lower(email) = lower(auth.jwt() ->> 'email')
     and auth_user_id is null
     and not exists (select 1 from empresas where owner_id = auth.uid())
$$;

-- Garante que a assinatura só é gravada para o contracheque certo e com o mesmo arquivo enviado pela empresa
create or replace function validar_assinatura() returns trigger
language plpgsql security definer set search_path = public as $$
declare c contracheques%rowtype;
begin
  select * into c from contracheques where id = new.contracheque_id;
  if c.funcionario_id <> new.funcionario_id then
    raise exception 'Este contracheque não pertence a este funcionário';
  end if;
  if new.sha256_documento <> c.sha256 then
    raise exception 'O documento visualizado não confere com o documento enviado pela empresa';
  end if;
  return new;
end $$;

create trigger antes_de_assinar
  before insert on assinaturas
  for each row execute function validar_assinatura();

-- ---------- SEGURANÇA (RLS) ----------

alter table empresas enable row level security;
alter table funcionarios enable row level security;
alter table contracheques enable row level security;
alter table assinaturas enable row level security;

-- empresas
create policy "empresa: dono acessa a propria empresa" on empresas for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "funcionario: ve a empresa onde trabalha" on empresas for select
  using (id in (select minha_empresa_funcionario()));

-- funcionarios
create policy "empresa: gerencia seus funcionarios" on funcionarios for all
  using (empresa_id in (select minhas_empresas()))
  with check (empresa_id in (select minhas_empresas()));
create policy "funcionario: ve o proprio cadastro" on funcionarios for select
  using (auth_user_id = auth.uid());

-- contracheques
create policy "empresa: gerencia contracheques" on contracheques for all
  using (empresa_id in (select minhas_empresas()))
  with check (empresa_id in (select minhas_empresas()));
create policy "funcionario: ve os proprios contracheques" on contracheques for select
  using (funcionario_id in (select meus_funcionarios()));

-- assinaturas (sem update/delete: são imutáveis)
create policy "empresa: ve as assinaturas da sua empresa" on assinaturas for select
  using (contracheque_id in (
    select id from contracheques where empresa_id in (select minhas_empresas())
  ));
create policy "funcionario: ve as proprias assinaturas" on assinaturas for select
  using (funcionario_id in (select meus_funcionarios()));
create policy "funcionario: assina os proprios contracheques" on assinaturas for insert
  with check (funcionario_id in (select meus_funcionarios()));

-- ---------- ARMAZENAMENTO DOS PDFs ----------
-- Caminho do arquivo: <empresa_id>/<funcionario_id>/<arquivo>.pdf

insert into storage.buckets (id, name, public)
values ('contracheques', 'contracheques', false)
on conflict (id) do nothing;

create policy "empresa envia PDFs" on storage.objects for insert to authenticated
  with check (bucket_id = 'contracheques'
    and (storage.foldername(name))[1] in (select m::text from minhas_empresas() m));

create policy "empresa le PDFs" on storage.objects for select to authenticated
  using (bucket_id = 'contracheques'
    and (storage.foldername(name))[1] in (select m::text from minhas_empresas() m));

create policy "funcionario le os proprios PDFs" on storage.objects for select to authenticated
  using (bucket_id = 'contracheques'
    and (storage.foldername(name))[2] in (select m::text from meus_funcionarios() m));
