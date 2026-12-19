begin;
create table public.cliply_edits (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id uuid not null,
 title text not null check (char_length(title) between 1 and 120),
 seconds float8 not null check(seconds>=0 and seconds<864000),
 duration smallint not null check(duration in (15,30,45,60)),
 bytes bigint not null check(bytes>0),
 saved timestamptz not null default now(),
 primary key(owner_id,id)
);
alter table public.cliply_edits enable row level security;
revoke all on public.cliply_edits from anon, public, authenticated;
grant select,insert,update,delete on public.cliply_edits to authenticated;
create policy own_edits on public.cliply_edits for all to authenticated
using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
commit;
