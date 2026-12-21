import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("isolated SQL: payment request throttle, staff-only rows, all presets and custom amounts generate one outbox per confirmed payment",async()=>{
 const db=new PGlite();
 try {
  const owner=randomUUID(), registration=randomUUID(), team=randomUUID(), account=randomUUID();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create table public.tryout_submissions(id uuid primary key, athlete_first_name text, athlete_last_name text,parent_email text); create table public.teams(id uuid primary key,name text); insert into auth.users values('${owner}'); insert into tryout_submissions values('${registration}','Synthetic','Athlete','parent@example.test'); insert into teams values('${team}','15U');`);
  for(const file of ["20261021_team_fee_ledger.sql","20261021_stripe_checkout.sql","20261221140000_season_payment_preview.sql"]) await db.exec(fs.readFileSync("supabase/migrations/"+file,"utf8"));
  await db.query("insert into team_fee_accounts(id,registration_id,team_id,season,fee_cents,created_by) values($1,$2,$3,'2027',75000,$4)",[account,registration,team,owner]);
  for(const role of ["anon","authenticated"]){
   await db.exec("set role "+role);
   await assert.rejects(db.query("select * from season_payment_attempts"),/permission denied/);
   await assert.rejects(db.query("select * from season_payment_notifications"),/permission denied/);
   await db.exec("reset role");
  }
  await db.exec("set role service_role");
  const request=randomUUID();
  const register=(id,amount)=>db.query("select register_season_payment_attempt($1,'synthetic athlete','parent@example.test','15U',$2) as state",[id,amount]);
  assert.equal((await register(request,35000)).rows[0].state,"STARTED");
  assert.equal((await register(request,35000)).rows[0].state,"STARTED");
  assert.equal((await register(request,25000)).rows[0].state,null);
  for(let i=0;i<7;i++) assert.equal((await register(randomUUID(),25000)).rows[0].state,"STARTED");
  assert.equal((await register(randomUUID(),25000)).rows[0].state,null);
  // Each successful option is exercised in isolation after a confirmed refund restores the balance.
  for(const cents of [25000,37500,75000,35000]){
   const link=randomUUID(), session="cs_"+link, pi="pi_"+link;
   await db.query("select reserve_team_fee_checkout($1,$2,$3,$4)",[link,account,cents,owner]);
   const sync=(paid,refund,status)=>db.query("select sync_team_fee_checkout($1,$2,$3,$4,$5,$6)",[link,session,pi,paid,refund,status]);
   await sync(false,0,"PENDING");assert.equal((await db.query("select count(*)::int n from season_payment_notifications where checkout_id=$1",[link])).rows[0].n,0);
   await sync(true,0,"PAID");await sync(true,0,"PAID");
   const result=await db.query("select id,payload from season_payment_notifications where checkout_id=$1",[link]);
   assert.equal(result.rows.length,2);assert.equal(result.rows[0].payload.amount_cents,cents);assert.equal(result.rows[0].payload.paid_cents,cents);
   const notice=result.rows[0].id;
   assert.equal((await db.query("select claim_season_payment_notification($1) as ok",[notice])).rows[0].ok,true);
   assert.equal((await db.query("select claim_season_payment_notification($1) as ok",[notice])).rows[0].ok,false);
   await sync(true,cents,"REFUNDED");
  }
 }finally{await db.close()}
});
