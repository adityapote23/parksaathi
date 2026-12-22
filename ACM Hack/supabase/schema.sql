begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'visitor' check (role in ('visitor', 'owner', 'admin')),
  owner_verified boolean not null default false
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'rejected')),
  verified_at timestamptz,
  data jsonb not null check (
    jsonb_typeof(data) = 'object'
    and data ?& array['name', 'destination', 'category', 'lat', 'lng', 'position', 'distance', 'prices', 'status', 'capacity', 'available', 'hours']
    and length(trim(data->>'name')) between 1 and 120
    and data->>'category' in ('Parking', 'Rest Areas', 'Food')
    and data->>'status' in ('Available', 'Full', 'Closed', 'Unknown')
    and (data->>'lat')::numeric between -90 and 90
    and (data->>'lng')::numeric between -180 and 180
    and (data->>'capacity')::integer >= 0
    and (data->>'available')::integer between 0 and (data->>'capacity')::integer
    and (data->>'distance')::integer between 0 and 100000
    and jsonb_typeof(data->'prices') = 'object'
  ),
  created_at timestamptz not null default now()
);
create index on public.listings (owner);
create index on public.listings (approval);

create table public.destinations (
  id text primary key check (length(id) between 1 and 120),
  name text not null check (length(trim(name)) between 1 and 100),
  temple text not null check (length(trim(temple)) between 1 and 120),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180)
);
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings on delete cascade,
  author text not null check (length(trim(author)) between 1 and 80),
  stars integer not null check (stars between 1 and 5),
  message text not null check (length(trim(message)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.reviews (listing_id);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings on delete cascade,
  message text not null check (length(trim(message)) between 1 and 1000),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.reports (listing_id);
create table public.listing_views (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.listing_views (listing_id);

create function public.parkzone_current_role() returns text
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles where id = (select auth.uid());
$$;
revoke all on function public.parkzone_current_role() from public;
grant execute on function public.parkzone_current_role() to anon, authenticated;

create function public.parkzone_create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, role) values (
    new.id, case when new.raw_user_meta_data->>'requested_role' = 'owner' then 'owner' else 'visitor' end
  );
  return new;
end;
$$;
revoke all on function public.parkzone_create_profile() from public;
create trigger parkzone_auth_user_created after insert on auth.users
for each row execute function public.parkzone_create_profile();

create function public.parkzone_guard_listing() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.approval = 'approved'
     and new.approval is distinct from old.approval
     and not exists (select 1 from public.profiles where id = new.owner and owner_verified) then
    raise exception 'Verify the owner before approving this listing';
  end if;
  if new.data->>'name' is distinct from old.data->>'name'
     or new.data->>'lat' is distinct from old.data->>'lat'
     or new.data->>'lng' is distinct from old.data->>'lng'
     or new.data->>'destination' is distinct from old.data->>'destination'
     or new.data->>'category' is distinct from old.data->>'category' then
    new.approval := 'pending';
    new.verified_at := null;
  end if;
  return new;
end;
$$;
revoke all on function public.parkzone_guard_listing() from public;
create trigger parkzone_guard_listing before update on public.listings
for each row execute function public.parkzone_guard_listing();

alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.destinations enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;
alter table public.listing_views enable row level security;

revoke all on public.profiles, public.listings, public.destinations, public.reviews, public.reports, public.listing_views from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (owner_verified) on public.profiles to authenticated;
grant select on public.listings, public.destinations, public.reviews to anon, authenticated;
grant insert (id, owner, data), update (data, approval, verified_at) on public.listings to authenticated;
grant insert, update, delete on public.destinations to authenticated;
grant insert (listing_id, author, stars, message) on public.reviews to anon, authenticated;
grant insert (listing_id, message) on public.reports to anon, authenticated;
grant insert (listing_id) on public.listing_views to anon, authenticated;
grant select on public.reports, public.listing_views to authenticated;
grant update (resolved) on public.reports to authenticated;

create policy "Read own profile or administer" on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.parkzone_current_role()) = 'admin');
create policy "Verify owners as admin" on public.profiles for update to authenticated
using ((select public.parkzone_current_role()) = 'admin' and role = 'owner')
with check ((select public.parkzone_current_role()) = 'admin' and role = 'owner');

create policy "Read approved listings" on public.listings for select to anon, authenticated
using (approval = 'approved');
create policy "Read owned or administered listings" on public.listings for select to authenticated
using (owner = (select auth.uid()) or (select public.parkzone_current_role()) = 'admin');
create policy "Register owned listings" on public.listings for insert to authenticated
with check (owner = (select auth.uid()) and (select public.parkzone_current_role()) = 'owner' and approval = 'pending' and verified_at is null);
create policy "Update owned or administered listings" on public.listings for update to authenticated
using ((owner = (select auth.uid()) and (select public.parkzone_current_role()) = 'owner') or (select public.parkzone_current_role()) = 'admin')
with check ((owner = (select auth.uid()) and (select public.parkzone_current_role()) = 'owner') or (select public.parkzone_current_role()) = 'admin');

-- Owners may edit listing data. Approval and verification are admin decisions.
create function public.parkzone_require_admin_for_approval() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user = 'authenticated'
     and (select public.parkzone_current_role()) is distinct from 'admin'
     and (new.approval is distinct from old.approval or new.verified_at is distinct from old.verified_at) then
    raise exception 'Only an administrator can verify or change listing approval';
  end if;
  return new;
end;
$$;
create trigger parkzone_admin_approval before update on public.listings
for each row execute function public.parkzone_require_admin_for_approval();

create policy "Read destinations" on public.destinations for select to anon, authenticated using (true);
create policy "Manage destinations as admin" on public.destinations for all to authenticated
using ((select public.parkzone_current_role()) = 'admin') with check ((select public.parkzone_current_role()) = 'admin');
create policy "Read reviews of visible listings" on public.reviews for select to anon, authenticated
using (exists (select 1 from public.listings where id = listing_id));
create policy "Review approved listings" on public.reviews for insert to anon, authenticated
with check (exists (select 1 from public.listings where id = listing_id and approval = 'approved'));
create policy "Report approved listings" on public.reports for insert to anon, authenticated
with check (not resolved and exists (select 1 from public.listings where id = listing_id and approval = 'approved'));
create policy "Read reports as admin" on public.reports for select to authenticated
using ((select public.parkzone_current_role()) = 'admin');
create policy "Resolve reports as admin" on public.reports for update to authenticated
using ((select public.parkzone_current_role()) = 'admin') with check ((select public.parkzone_current_role()) = 'admin');
create policy "Count views of approved listings" on public.listing_views for insert to anon, authenticated
with check (exists (select 1 from public.listings where id = listing_id and approval = 'approved'));
create policy "Read owned listing analytics" on public.listing_views for select to authenticated
using ((select public.parkzone_current_role()) = 'admin' or exists (
  select 1 from public.listings where id = listing_id and owner = (select auth.uid())
));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('facility-photos', 'facility-photos', true, 5000000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Owners upload facility photos in their own folder" on storage.objects for insert to authenticated
with check (bucket_id = 'facility-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.parkzone_current_role()) = 'owner');

commit;
