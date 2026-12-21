-- Additive, service-only tables for season payment requests and confirmed-payment email outbox.
-- Do not apply to production until sandbox tests and owner approval.
begin;
create table if not exists public.season_payment_attempts (
 id uuid primary key, athlete_name text not null check(length(athlete_name) between 2 and 150),
 parent_email text not null check(length(parent_email) between 3 and 254),
 age_group text not null check(age_group in ('10U','12U/13U','14U','15U','18U')),
 amount_cents int not null check(amount_cents between 50 and 75000),
 state text not null default 'STARTED' check(state in ('STARTED','REVIEW','CHECKOUT','RESOLVED')),
 account_id uuid references public.team_fee_accounts(id),
 created_at timestamptz not null default now()
);
create index if not exists season_payment_attempts_recent on public.season_payment_attempts(created_at);
create index if not exists season_payment_attempts_email_recent on public.season_payment_attempts(parent_email,created_at);
alter table public.season_payment_attempts enable row level security;
revoke all on public.season_payment_attempts from public,anon,authenticated,service_role;
grant select,update(state,account_id),insert on public.season_payment_attempts to service_role;
create or replace function public.register_season_payment_attempt(p_id uuid,p_name text,p_email text,p_age_group text,p_amount_cents int)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare prior public.season_payment_attempts;
begin
 -- Serialize the small public intake's rate-limit counter and duplicate request checks.
 perform pg_advisory_xact_lock(20271221);
 select * into prior from public.season_payment_attempts where id=p_id;
 if found then
   if prior.athlete_name<>p_name or prior.parent_email<>p_email or prior.age_group<>p_age_group or prior.amount_cents<>p_amount_cents then
     return null;
   end if;
   if prior.state='RESOLVED' then return 'REVIEW'; end if;
   return prior.state;
 end if;
 if (select count(*) from public.season_payment_attempts where created_at>now()-interval '1 minute')>=60 or
    (select count(*) from public.season_payment_attempts where parent_email=p_email and created_at>now()-interval '15 minutes')>=8 then
   return null;
 end if;
 insert into public.season_payment_attempts(id,athlete_name,parent_email,age_group,amount_cents)
 values(p_id,p_name,p_email,p_age_group,p_amount_cents);
 return 'STARTED';
end;$$;
revoke all on function public.register_season_payment_attempt(uuid,text,text,text,int) from public,anon,authenticated;
grant execute on function public.register_season_payment_attempt(uuid,text,text,text,int) to service_role;

create table if not exists public.season_payment_notifications (
 id uuid primary key default gen_random_uuid(),
 transaction_id uuid not null references public.team_fee_transactions(id),
 checkout_id uuid not null references public.team_fee_checkouts(id),
 audience text not null check(audience in ('OWNER','PARENT')),
 payload jsonb not null,
 state text not null default 'QUEUED' check(state in ('QUEUED','SENDING','SENT','FAILED','REVIEW')),
 attempts int not null default 0,
 first_attempt_at timestamptz,
 lease_until timestamptz,
 provider_id text,
 created_at timestamptz not null default now(),
 unique(transaction_id,audience)
);
create index if not exists season_payment_notifications_checkout on public.season_payment_notifications(checkout_id);
alter table public.season_payment_notifications enable row level security;
revoke all on public.season_payment_notifications from public,anon,authenticated,service_role;
grant select,update(state,provider_id,lease_until,attempts,first_attempt_at) on public.season_payment_notifications to service_role;
-- Invoked within the existing service-only sync transaction, so a confirmed payment and
-- its notification records are committed together; it never sends email in SQL.
create or replace function public.queue_season_payment_notifications() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
declare detail jsonb; account public.team_fee_accounts; total_paid bigint; player text; email text; team_name text;
begin
 if new.kind<>'PAYMENT' or left(new.reference,7)<>'stripe:' then return new; end if;
 select * into account from public.team_fee_accounts where id=new.account_id;
 if account.season<>'2027' then return new; end if;
 select concat_ws(' ',athlete_first_name,athlete_last_name),parent_email into player,email from public.tryout_submissions where id=account.registration_id;
 select name into team_name from public.teams where id=account.team_id;
 select coalesce(sum(case when kind='PAYMENT' then amount_cents else -amount_cents end),0) into total_paid from public.team_fee_transactions where account_id=account.id;
 detail=jsonb_build_object('athlete',player,'team',team_name,'parent_email',email,'amount_cents',new.amount_cents,
   'paid_cents',total_paid,'fee_cents',account.fee_cents,'discount_cents',account.discount_cents,'due_date',account.due_date,'season',account.season,'paid_on',new.paid_on);
 insert into public.season_payment_notifications(transaction_id,checkout_id,audience,payload)
 values(new.id,new.request_id,'OWNER',detail),(new.id,new.request_id,'PARENT',detail)
 on conflict(transaction_id,audience) do nothing;
 return new;
end;$$;
revoke all on function public.queue_season_payment_notifications() from public,anon,authenticated,service_role;
drop trigger if exists season_payment_notification_outbox on public.team_fee_transactions;
create trigger season_payment_notification_outbox after insert on public.team_fee_transactions for each row execute function public.queue_season_payment_notifications();

create or replace function public.claim_season_payment_notification(p_id uuid)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 -- Provider idempotency expires after 24h. Escalate uncertain older delivery to owner review instead of re-sending.
 update public.season_payment_notifications set state='REVIEW',lease_until=null
 where id=p_id and state not in ('SENT','REVIEW') and first_attempt_at<now()-interval '23 hours';
 update public.season_payment_notifications set state='SENDING',attempts=attempts+1,
 first_attempt_at=coalesce(first_attempt_at,now()),lease_until=now()+interval '2 minutes'
 where id=p_id and (state in ('QUEUED','FAILED') or (state='SENDING' and lease_until<now()));
 return found;
end;$$;
revoke all on function public.claim_season_payment_notification(uuid) from public,anon,authenticated;
grant execute on function public.claim_season_payment_notification(uuid) to service_role;
commit;
