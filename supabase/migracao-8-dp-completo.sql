-- =====================================================
-- MIGRAÇÃO 8: app Meu DP completo
--   * mais dados do colaborador (aba "Meus dados")
--   * avisos da empresa/contabilidade (aba "Início")
--   * férias (aba "Férias")
--   * datas da empresa no calendário (aba "Calendário")
-- Rode UMA vez no SQL Editor do Supabase, depois das migrações 1 a 7.
-- =====================================================

-- ---------- DADOS DO COLABORADOR ----------
alter table funcionarios add column if not exists data_admissao date;
alter table funcionarios add column if not exists data_nascimento date;
alter table funcionarios add column if not exists departamento text;
alter table funcionarios add column if not exists rg text;
alter table funcionarios add column if not exists pis text;
alter table funcionarios add column if not exists ctps text;
alter table funcionarios add column if not exists telefone text;
alter table funcionarios add column if not exists endereco text;
-- O funcionário só LÊ o próprio cadastro (regra já existente). Quem altera é a empresa.

-- ---------- AVISOS (aba Início) ----------
create table if not exists avisos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  titulo text not null,
  texto text not null,
  criado_em timestamptz not null default now()
);
alter table avisos enable row level security;

drop policy if exists "empresa: gerencia avisos" on avisos;
create policy "empresa: gerencia avisos" on avisos for all
  using (empresa_id in (select minhas_empresas()))
  with check (empresa_id in (select minhas_empresas()));

drop policy if exists "funcionario: le avisos da empresa" on avisos;
create policy "funcionario: le avisos da empresa" on avisos for select
  using (empresa_id in (select minha_empresa_funcionario()));

-- ---------- FÉRIAS ----------
-- Cada linha é um período de férias marcado pela empresa.
-- aquisitivo_inicio diz a qual período aquisitivo as férias pertencem
-- (o período vai da data de admissão até um dia antes do aniversário de admissão).
create table if not exists ferias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  funcionario_id uuid not null references funcionarios(id) on delete cascade,
  aquisitivo_inicio date not null,
  inicio date not null,
  dias int not null check (dias between 1 and 30),
  observacao text,
  criado_em timestamptz not null default now()
);
alter table ferias enable row level security;

drop policy if exists "empresa: gerencia ferias" on ferias;
create policy "empresa: gerencia ferias" on ferias for all
  using (empresa_id in (select minhas_empresas()))
  with check (
    empresa_id in (select minhas_empresas())
    and funcionario_id in (select id from funcionarios where empresa_id in (select minhas_empresas()))
  );

drop policy if exists "funcionario: ve as proprias ferias" on ferias;
create policy "funcionario: ve as proprias ferias" on ferias for select
  using (funcionario_id in (select meus_funcionarios()));

-- ---------- CALENDÁRIO DA EMPRESA ----------
-- O app já mostra os feriados do Rio. Aqui a empresa acrescenta as próprias datas
-- (recesso, ponto facultativo, emenda de feriado, confraternização etc.).
create table if not exists datas_calendario (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  data date not null,
  nome text not null,
  criado_em timestamptz not null default now()
);
alter table datas_calendario enable row level security;

drop policy if exists "empresa: gerencia calendario" on datas_calendario;
create policy "empresa: gerencia calendario" on datas_calendario for all
  using (empresa_id in (select minhas_empresas()))
  with check (empresa_id in (select minhas_empresas()));

drop policy if exists "funcionario: ve calendario da empresa" on datas_calendario;
create policy "funcionario: ve calendario da empresa" on datas_calendario for select
  using (empresa_id in (select minha_empresa_funcionario()));
