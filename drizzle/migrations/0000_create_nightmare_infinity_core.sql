create type public.app_role as enum ('admin', 'user');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Nightmare User',
  avatar_url text,
  bio text not null default '',
  preferences jsonb not null default '{"model":"openai/gpt-6.1-sol","webSearch":true,"voiceOutput":false}'::jsonb,
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'New transmission',
  model text not null default 'openai/gpt-6.1-sol',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  content text not null,
  source_conversation_id uuid references public.conversations(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  name text not null,
  mime_type text not null,
  size_bytes integer not null,
  extracted_text text not null default '',
  created_at timestamptz not null default now()
);

create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.system_settings (
  id text primary key default 'global',
  default_model text not null default 'openai/gpt-6.1-sol',
  system_prompt text not null default 'You are NIGHTMARE ∞, a precise, creative, secure AI copilot. Give useful, direct answers and use Markdown for code and structured explanations.',
  web_search_enabled boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index conversations_user_id_last_message_idx on public.conversations (user_id, last_message_at desc);
create index messages_conversation_id_created_idx on public.messages (conversation_id, created_at);
create index messages_user_id_idx on public.messages (user_id);
create index memories_user_id_updated_idx on public.memories (user_id, updated_at desc);
create index memories_source_conversation_idx on public.memories (source_conversation_id);
create index documents_user_id_created_idx on public.documents (user_id, created_at desc);
create index usage_events_user_id_created_idx on public.usage_events (user_id, created_at desc);
create index usage_events_created_idx on public.usage_events (created_at desc);
create index user_roles_user_id_idx on public.user_roles (user_id);

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, delete on public.user_roles to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, update, delete on public.messages to authenticated;
grant select, insert, update, delete on public.memories to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert on public.usage_events to authenticated;
grant select, update on public.system_settings to authenticated;
grant all on public.profiles, public.user_roles, public.conversations, public.messages, public.memories, public.documents, public.usage_events, public.system_settings to service_role;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.memories enable row level security;
alter table public.documents enable row level security;
alter table public.usage_events enable row level security;
alter table public.system_settings enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  assigned_role public.app_role;
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(new.email, '@', 1), ''),
      'Nightmare User'
    )
  );

  if not exists (select 1 from public.user_roles where role = 'admin') then
    assigned_role := 'admin';
  else
    assigned_role := 'user';
  end if;

  insert into public.user_roles (user_id, role) values (new.id, assigned_role);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();
create trigger memories_updated_at before update on public.memories
  for each row execute function public.set_updated_at();
create trigger system_settings_updated_at before update on public.system_settings
  for each row execute function public.set_updated_at();

create policy "Users and admins can read profiles" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Users and admins can update profiles" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')))
  with check (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create policy "Users can read own roles and admins read all" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can assign roles" on public.user_roles
  for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can remove roles" on public.user_roles
  for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

create policy "Users can read own conversations" on public.conversations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users can create own conversations" on public.conversations
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users can update own conversations" on public.conversations
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users can delete own conversations" on public.conversations
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users can read own messages" on public.messages
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users can create own messages" on public.messages
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and conversation_id in (select id from public.conversations where user_id = (select auth.uid()))
  );
create policy "Users can delete own messages" on public.messages
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users can read own memories" on public.memories
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users can create own memories" on public.memories
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users can update own memories" on public.memories
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users can delete own memories" on public.memories
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users can read own documents" on public.documents
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users can create own documents" on public.documents
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users can update own documents" on public.documents
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users can delete own documents" on public.documents
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users can read own usage and admins read all" on public.usage_events
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Users can create own usage events" on public.usage_events
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Admins can read AI settings" on public.system_settings
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins can update AI settings" on public.system_settings
  for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));

insert into public.system_settings (id) values ('global');