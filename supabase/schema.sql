-- ============================================================
-- Nossa Agenda (app-casal) — schema do Supabase (Postgres)
-- Rode no SQL Editor do seu projeto Supabase (gratuito).
-- Depois configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no deploy
-- e ligue a sincronização em Ajustes, nos dois celulares.
--
-- Modelo: cada linha tem owner_id (quem criou), household_id (o casal),
-- updated_at e deleted_at. Conflito resolve por "última escrita vence".
-- As tabelas só são usadas quando a sincronização está ligada no app;
-- sem isso, tudo fica local no aparelho.
-- ============================================================

create extension if not exists pgcrypto;

-- Casa (o casal). Um usuário pode estar em uma casa; os dois usam a mesma.
create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Nossa casa',
  created_at timestamptz not null default now()
);

create table if not exists household_members (
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists tasks (
  id uuid primary key,
  household_id uuid not null references households(id) on delete cascade,
  owner_id uuid not null,
  title text not null,
  date date not null,
  minute_of_day int not null default -1,
  is_event boolean not null default false,
  done boolean not null default false,
  done_at timestamptz,
  remind boolean not null default true,
  location text not null default '',
  important boolean not null default false,
  category text not null default '',
  owner_label text not null default 'eu',
  shared boolean not null default true,
  notes text not null default '',
  repeat_rule text not null default '',
  series_id uuid,
  -- Cobrança por repetição (função remind): quando foi o último push de
  -- cobrança desta tarefa e quantos já foram enviados.
  last_nag_at timestamptz,
  nag_count int not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists routines (
  id uuid primary key,
  household_id uuid not null references households(id) on delete cascade,
  owner_id uuid not null,
  name text not null,
  category text not null default '',
  start_min int not null default 480,
  end_min int not null default 1200,
  step_min int not null default 0,
  every_n int not null default 1,
  unit text not null default 'D',
  start_date date not null,
  end_date date,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists lists (
  id uuid primary key,
  household_id uuid not null references households(id) on delete cascade,
  owner_id uuid not null,
  kind text not null check (kind in ('C', 'V')),
  name text not null,
  destination text not null default '',
  date date,
  shared boolean not null default true,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists list_items (
  id uuid primary key,
  list_id uuid not null references lists(id) on delete cascade,
  text text not null,
  qty text not null default '',
  group_name text not null default '',
  done boolean not null default false
);

-- ============================================================
-- Web Push: inscrições dos aparelhos (um por navegador/aparelho).
-- A função Supabase `remind` lê esta tabela para saber para onde enviar.
-- endpoint é único: reinstalar o app gera uma inscrição nova e o upsert
-- por endpoint evita duplicatas do mesmo aparelho.
-- p256dh/auth são as chaves da inscrição (não são segredo do servidor,
-- mas só o servidor com a VAPID privada consegue enviar para elas).
-- ============================================================
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  household_id uuid references households(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  -- De quem é o aparelho dono desta inscrição: 'a' = primeira pessoa
  -- (nameA, "eu"), 'b' = segunda pessoa (nameB, "ela"). Os dois aparelhos
  -- usam o mesmo login (mesmo user_id), então é esta coluna que diz para
  -- quem o push toca — a função `remind` filtra por ela conforme o dono
  -- da tarefa ('eu' → 'a', 'ela' → 'b', 'nos' → as duas).
  person text not null default 'a' check (person in ('a', 'b')),
  user_agent text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_tasks_household_date on tasks (household_id, date);
create index if not exists idx_tasks_due on tasks (date, done, remind) where deleted_at is null;
create index if not exists idx_push_user on push_subscriptions (user_id);
create index if not exists idx_push_household on push_subscriptions (household_id);
create index if not exists idx_push_person on push_subscriptions (household_id, person);

-- ============================================================
-- Segurança (RLS): só quem é membro da casa vê/escreve nas linhas dela.
-- Ative o RLS depois de criar as tabelas. As policies abaixo cobrem o uso
-- do app com login por link mágico (auth.users). O service_role (usado
-- pela Edge Function `remind`) passa por cima do RLS.
-- ============================================================
alter table households enable row level security;
alter table household_members enable row level security;
alter table tasks enable row level security;
alter table routines enable row level security;
alter table lists enable row level security;
alter table list_items enable row level security;
alter table push_subscriptions enable row level security;

create policy "membros veem a propria casa" on households
  for select using (exists (select 1 from household_members m where m.household_id = households.id and m.user_id = auth.uid()));
create policy "membros criam casa" on households
  for insert with check (true);

create policy "membros veem membros da casa" on household_members
  for select using (user_id = auth.uid() or exists (select 1 from household_members m where m.household_id = household_members.household_id and m.user_id = auth.uid()));
-- Entrar na casa: só o próprio usuário, e só quando a casa ainda não tem
-- ninguém (primeiro login, que cria a casa e vira owner) ou quando quem
-- insere já é membro da casa (convite feito por um membro). Sem isto,
-- qualquer conta logada poderia se colocar em qualquer casa sabendo o
-- household_id — as travas das outras tabelas não adiantariam.
--
-- Por que as funções SECURITY DEFINER: um `NOT EXISTS (select ... from
-- household_members)` direto na policy seria avaliado com o RLS ligado, e
-- o RLS esconderia os membros existentes de quem não é da casa — o
-- atacante veria a casa "vazia" e o teste deixaria passar. As funções
-- abaixo passam por cima do RLS e enxergam os membros de verdade.
create or replace function public.household_has_members(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.household_members where household_id = p_household_id);
$$;

create or replace function public.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.household_members where household_id = p_household_id and user_id = auth.uid());
$$;

drop policy if exists "usuario entra na casa" on household_members;
create policy "usuario entra na casa" on household_members
  for insert with check (
    (user_id = auth.uid() AND NOT public.household_has_members(household_id))
    OR public.is_household_member(household_id)
  );

create policy "membros da casa veem tarefas" on tasks
  for select using (exists (select 1 from household_members m where m.household_id = tasks.household_id and m.user_id = auth.uid()));
create policy "membros da casa escrevem tarefas" on tasks
  for all using (exists (select 1 from household_members m where m.household_id = tasks.household_id and m.user_id = auth.uid()))
  with check (exists (select 1 from household_members m where m.household_id = tasks.household_id and m.user_id = auth.uid()));

create policy "membros da casa veem rotinas" on routines
  for select using (exists (select 1 from household_members m where m.household_id = routines.household_id and m.user_id = auth.uid()));
create policy "membros da casa escrevem rotinas" on routines
  for all using (exists (select 1 from household_members m where m.household_id = routines.household_id and m.user_id = auth.uid()))
  with check (exists (select 1 from household_members m where m.household_id = routines.household_id and m.user_id = auth.uid()));

create policy "membros da casa veem listas" on lists
  for select using (exists (select 1 from household_members m where m.household_id = lists.household_id and m.user_id = auth.uid()));
create policy "membros da casa escrevem listas" on lists
  for all using (exists (select 1 from household_members m where m.household_id = lists.household_id and m.user_id = auth.uid()))
  with check (exists (select 1 from household_members m where m.household_id = lists.household_id and m.user_id = auth.uid()));

create policy "membros veem itens de listas da casa" on list_items
  for select using (exists (select 1 from lists l join household_members m on m.household_id = l.household_id where l.id = list_items.list_id and m.user_id = auth.uid()));
create policy "membros escrevem itens de listas da casa" on list_items
  for all using (exists (select 1 from lists l join household_members m on m.household_id = l.household_id where l.id = list_items.list_id and m.user_id = auth.uid()))
  with check (exists (select 1 from lists l join household_members m on m.household_id = l.household_id where l.id = list_items.list_id and m.user_id = auth.uid()));

create policy "usuario gerencia suas inscricoes de push" on push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
