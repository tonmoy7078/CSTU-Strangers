-- CSTU Strangers: run this in Supabase SQL Editor.
create table if not exists public.stranger_queue (
  user_id uuid primary key,
  room_id uuid,
  status text not null default 'waiting' check (status in ('waiting','matched')),
  created_at timestamptz not null default now()
);
create table if not exists public.stranger_rooms (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null,
  user_b uuid not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.stranger_rooms(id) on delete cascade,
  sender_id uuid not null,
  body text not null,
  kind text not null default 'text' check (kind in ('text','image')),
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
alter table public.stranger_queue enable row level security;
alter table public.stranger_rooms enable row level security;
-- Public anonymous access is intentionally broad for the prototype. Before launch,
-- replace with stricter policies/RPC validation, rate limits, moderation and abuse controls.
create policy "anon read messages" on public.messages for select to anon, authenticated using (true);
create policy "anon send messages" on public.messages for insert to anon, authenticated with check (true);
create policy "anon read queue" on public.stranger_queue for select to anon, authenticated using (true);
create policy "anon manage queue" on public.stranger_queue for all to anon, authenticated using (true) with check (true);
create policy "anon read rooms" on public.stranger_rooms for select to anon, authenticated using (true);
create policy "anon create rooms" on public.stranger_rooms for insert to anon, authenticated with check (true);

create or replace function public.find_or_create_stranger_room(p_user_id uuid)
returns json language plpgsql security definer set search_path=public as $$
declare q stranger_queue%rowtype; rid uuid;
begin
  insert into stranger_queue(user_id,status,room_id) values(p_user_id,'waiting',null)
  on conflict(user_id) do update set status='waiting',room_id=null,created_at=now();
  select * into q from stranger_queue where status='waiting' and user_id<>p_user_id
    order by created_at for update skip locked limit 1;
  if found then
    insert into stranger_rooms(user_a,user_b) values(q.user_id,p_user_id) returning id into rid;
    update stranger_queue set status='matched',room_id=rid where user_id in (q.user_id,p_user_id);
  else
    return json_build_object('room_id',null,'status','waiting');
  end if;
  return json_build_object('room_id',rid,'status','matched');
end $$;

create or replace function public.leave_stranger_room(p_user_id uuid,p_room_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  update stranger_rooms set active=false where id=p_room_id and (user_a=p_user_id or user_b=p_user_id);
  delete from stranger_queue where user_id=p_user_id;
end $$;
alter publication supabase_realtime add table public.messages;
