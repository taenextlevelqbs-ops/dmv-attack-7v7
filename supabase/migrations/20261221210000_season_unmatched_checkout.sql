-- Unmatched parent details must not prevent checkout. Hold verified money unallocated until owner review.
begin;
alter table public.team_fee_checkouts add column if not exists unmatched boolean not null default false;
alter table public.team_fee_checkouts alter column account_id drop not null;
alter table public.team_fee_checkouts add constraint season_unmatched_account_required check (unmatched or account_id is not null);
alter table public.season_payment_notifications alter column transaction_id drop not null;
create unique index season_unmatched_once on public.season_payment_notifications(checkout_id,audience) where transaction_id is null;
create or replace function public.reserve_team_fee_checkout(p_id uuid,p_account_id uuid,p_amount_cents integer,p_created_by uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare account public.team_fee_accounts; existing public.team_fee_checkouts; net_paid bigint; reserved bigint;
begin
 select * into account from public.team_fee_accounts where id=p_account_id for update;
 if not found then raise exception 'Account not found';end if;
 select * into existing from public.team_fee_checkouts where id=p_id;
 if found then
  if existing.unmatched or existing.account_id is distinct from p_account_id or existing.amount_cents<>p_amount_cents or existing.created_by<>p_created_by then
   raise exception 'Retry details changed';end if;
  return;
 end if;
 select coalesce(sum(case when kind='PAYMENT' then amount_cents else -amount_cents end),0) into net_paid
 from public.team_fee_transactions where account_id=p_account_id;
 select coalesce(sum(amount_cents),0) into reserved from public.team_fee_checkouts where account_id=p_account_id
 and not paid and status not in ('FAILED','EXPIRED') and (created_at>now()-interval '24 hours' or status='PENDING');
 if p_amount_cents>account.fee_cents-account.discount_cents-net_paid-reserved then
  raise exception 'Existing checkout links already reserve this balance. Review pending links before creating another.' using errcode='22023';
 end if;
 insert into public.team_fee_checkouts(id,account_id,amount_cents,created_by) values(p_id,p_account_id,p_amount_cents,p_created_by);
end;$$;
revoke all on function public.reserve_team_fee_checkout(uuid,uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.reserve_team_fee_checkout(uuid,uuid,integer,uuid) to service_role;

create or replace function public.reserve_unmatched_season_checkout(p_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare attempt public.season_payment_attempts; existing public.team_fee_checkouts; creator uuid;
begin
 select * into attempt from public.season_payment_attempts where id=p_id for update;
 if not found or attempt.state not in ('STARTED','CHECKOUT','REVIEW') then raise exception 'Unknown payment attempt'; end if;
 select * into existing from public.team_fee_checkouts where id=p_id;
 if found then
  if not existing.unmatched or existing.amount_cents<>attempt.amount_cents then raise exception 'Checkout details changed'; end if;
  return;
 end if;
 select updated_by into creator from public.team_fee_settings where id='default';
 if creator is null then raise exception 'Payment settings unavailable'; end if;
 insert into public.team_fee_checkouts(id,account_id,amount_cents,created_by,unmatched)
 values(p_id,null,attempt.amount_cents,creator,true);
end;$$;
revoke all on function public.reserve_unmatched_season_checkout(uuid) from public,anon,authenticated;
grant execute on function public.reserve_unmatched_season_checkout(uuid) to service_role;

create or replace function public.sync_unmatched_season_checkout(p_id uuid,p_session_id text,p_intent_id text,p_paid boolean,p_refunded_cents int,p_status text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare link public.team_fee_checkouts; attempt public.season_payment_attempts; detail jsonb;
begin
 select * into link from public.team_fee_checkouts where id=p_id and unmatched for update;
 if not found then raise exception 'Unmatched checkout not found'; end if;
 if link.session_id is not null and link.session_id<>p_session_id then raise exception 'Session mismatch'; end if;
 if link.payment_intent_id is not null and link.payment_intent_id is distinct from p_intent_id then raise exception 'Payment mismatch'; end if;
 if p_status not in ('OPEN','PENDING','PAID','FAILED','EXPIRED','REFUNDED','PARTIALLY_REFUNDED','REVIEW_REQUIRED') or p_paid is null or p_refunded_cents is null or p_refunded_cents<0 or p_refunded_cents>link.amount_cents or (p_refunded_cents>0 and not p_paid) then raise exception 'Invalid payment state'; end if;
 if p_paid and not link.paid then
  select * into attempt from public.season_payment_attempts where id=p_id;
  if not found then raise exception 'Payment details unavailable'; end if;
  detail=jsonb_build_object('athlete',attempt.athlete_name,'team',attempt.age_group,'parent_email',attempt.parent_email,'amount_cents',link.amount_cents,'unallocated',true,'paid_on',(now() at time zone 'America/New_York')::date);
  insert into public.season_payment_notifications(transaction_id,checkout_id,audience,payload)
  values(null,p_id,'OWNER',detail),(null,p_id,'PARENT',detail) on conflict do nothing;
 end if;
 if link.account_id is not null and p_refunded_cents>link.refunded_cents then
  perform 1 from public.team_fee_accounts where id=link.account_id for update;
  insert into public.team_fee_transactions(account_id,request_id,kind,amount_cents,method,reference,note,paid_on,recorded_by)
  values(link.account_id,gen_random_uuid(),'REFUND',p_refunded_cents-link.refunded_cents,'OTHER','stripe-refund:'||p_session_id||':'||p_refunded_cents,'Stripe confirmed refund.',(now() at time zone 'America/New_York')::date,link.created_by);
 end if;
 update public.team_fee_checkouts set session_id=p_session_id,payment_intent_id=p_intent_id,paid=paid or p_paid,refunded_cents=greatest(refunded_cents,p_refunded_cents),
  status=case when p_status='REVIEW_REQUIRED' then 'REVIEW_REQUIRED' when greatest(refunded_cents,p_refunded_cents)=amount_cents then 'REFUNDED' when greatest(refunded_cents,p_refunded_cents)>0 then 'PARTIALLY_REFUNDED' when paid or p_paid then 'PAID' else p_status end,updated_at=now() where id=p_id;
end;$$;
revoke all on function public.sync_unmatched_season_checkout(uuid,text,text,boolean,int,text) from public,anon,authenticated;
grant execute on function public.sync_unmatched_season_checkout(uuid,text,text,boolean,int,text) to service_role;

-- The owner must assign the confirmed payment explicitly. No charge or email on allocation.
create or replace function public.allocate_unmatched_season_checkout(p_id uuid,p_account_id uuid,p_actor uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare link public.team_fee_checkouts; account public.team_fee_accounts; net_paid bigint; reserved bigint; paid_on_date date;
begin
 select * into link from public.team_fee_checkouts where id=p_id and unmatched for update;
 if not found then raise exception 'Payment unavailable'; end if;
 if link.account_id is not null then
  if link.account_id=p_account_id then return; end if;
  raise exception 'Payment already allocated';
 end if;
 if not link.paid or link.status not in ('PAID','PARTIALLY_REFUNDED') or link.refunded_cents=link.amount_cents or link.session_id is null then raise exception 'Payment not eligible for allocation'; end if;
 select * into account from public.team_fee_accounts where id=p_account_id and season='2027' for update;
 if not found then raise exception 'Season fee account not found'; end if;
 select coalesce(sum(case when kind='PAYMENT' then amount_cents else -amount_cents end),0) into net_paid from public.team_fee_transactions where account_id=account.id;
 select coalesce(sum(amount_cents),0) into reserved from public.team_fee_checkouts where account_id=account.id and not paid and status not in ('FAILED','EXPIRED') and (created_at>now()-interval '24 hours' or status='PENDING');
 if link.amount_cents-link.refunded_cents>account.fee_cents-account.discount_cents-net_paid-reserved then raise exception 'Payment exceeds available balance. Review existing payments and refunds first.'; end if;
 select (created_at at time zone 'America/New_York')::date into paid_on_date from public.season_payment_notifications where checkout_id=p_id limit 1;
 update public.team_fee_checkouts set account_id=account.id,updated_at=now() where id=p_id;
 insert into public.team_fee_transactions(account_id,request_id,kind,amount_cents,method,reference,note,paid_on,recorded_by)
 values(account.id,link.id,'PAYMENT',link.amount_cents,'OTHER','stripe:'||link.session_id,'Verified Stripe payment assigned by owner after registration review.',coalesce(paid_on_date,(now() at time zone 'America/New_York')::date),p_actor);
 if link.refunded_cents>0 then
  insert into public.team_fee_transactions(account_id,request_id,kind,amount_cents,method,reference,note,paid_on,recorded_by)
  values(account.id,gen_random_uuid(),'REFUND',link.refunded_cents,'OTHER','stripe-refund:'||link.session_id||':'||link.refunded_cents,'Stripe refund recorded before allocation.',(now() at time zone 'America/New_York')::date,p_actor);
 end if;
 update public.season_payment_attempts set account_id=account.id,state='RESOLVED' where id=p_id;
end;$$;
revoke all on function public.allocate_unmatched_season_checkout(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.allocate_unmatched_season_checkout(uuid,uuid,uuid) to service_role;
create or replace function public.queue_season_payment_notifications() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
declare detail jsonb; account public.team_fee_accounts; total_paid bigint; player text; email text; team_name text;
begin
 if new.kind<>'PAYMENT' or left(new.reference,7)<>'stripe:' then return new; end if;
 if exists(select 1 from public.team_fee_checkouts where id=new.request_id and unmatched) then return new; end if;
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

commit;
