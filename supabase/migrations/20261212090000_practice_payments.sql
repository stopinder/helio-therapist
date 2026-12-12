create table public.practice_stripe (
 user_id uuid primary key references auth.users on delete cascade,
 nonce text, deadline bigint, account text, credentials text, expires bigint, refreshing bigint
);
create table public.practice_payment_links (
 user_id uuid references public.practice_stripe on delete cascade,
 customer text, client_id uuid not null references public.clients on delete cascade,
 fee numeric(10,2) check (fee >= 0), currency text,
 primary key(user_id,customer)
);
alter table public.practice_stripe enable row level security;
alter table public.practice_payment_links enable row level security;
revoke all on public.practice_stripe, public.practice_payment_links from public, anon, authenticated;
grant all on public.practice_stripe, public.practice_payment_links to service_role;
