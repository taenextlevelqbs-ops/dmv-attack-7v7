import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { parsePayment, matchPaymentAccount, milestoneProgress } from "../lib/finance/season-payment.mjs";
import { summarizeAccount } from "../lib/finance/money.mjs";
import { syncCheckoutState } from "../lib/finance/stripe-sync.mjs";
import { dispatchSeasonNotifications } from "../lib/finance/season-notifications.mjs";

// All provider data is invented, all SQL lives in an in-memory PostgreSQL instance,
// and the email transport is a collector. No credentials or network requests.
const env = {
  VERCEL_ENV:"preview", DMV_SEASON_PAYMENT_PREVIEW:"true",
  NEXT_PUBLIC_SUPABASE_URL:"https://fixture.invalid",
  DMV_SEASON_TEST_DATABASE_URL:"https://fixture.invalid",
  STRIPE_SECRET_KEY:"sk_"+"test_fixture_only", STRIPE_WEBHOOK_SECRET:"fixture",
  DMV_SEASON_PAYMENT_NOTIFICATIONS_ENABLED:"true",
  DMV_SEASON_PAYMENT_TEST_EMAIL:"coach@example.invalid",
  DMV_ATTACK_EMAIL_FROM:"fixture@example.invalid", RESEND_API_KEY:"fixture",
};
test("offline end-to-end reconciliation: real SQL, actual balance calculation, fake Stripe and fake email delivery", async () => {
  const sql = new PGlite();
  try {
    const owner = randomUUID(), team = randomUUID();
    await sql.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema auth;create table auth.users(id uuid primary key);
      create table public.tryout_submissions(id uuid primary key,athlete_first_name text,athlete_last_name text,parent_email text);
      create table public.teams(id uuid primary key,name text);
      insert into auth.users values('${owner}');insert into teams values('${team}','15U');`);
    for(const name of ["20261021_team_fee_ledger.sql","20261021_stripe_checkout.sql","20261221140000_season_payment_preview.sql"])
      await sql.exec(fs.readFileSync("supabase/migrations/"+name,"utf8"));
    const rows = async (statement, params=[]) => (await sql.query(statement,params)).rows;
    const tables = new Set(["team_fee_checkouts","season_payment_notifications"]);
    const adapter = {
      from(table) {
        assert.ok(tables.has(table));
        return {
          select() { return { eq(column,value) {
            assert.ok(["id","checkout_id"].includes(column));
            const query = () => rows("select * from "+table+" where "+column+"=$1",[value]);
            return { then(resolve,reject) { return query().then(data=>({data})).then(resolve,reject); },
              async maybeSingle() {return {data:(await query())[0]??null};} };
          }}; },
          update(values) {return {async eq(column,value) {
            assert.equal(table,"season_payment_notifications");assert.equal(column,"id");
            const keys=Object.keys(values);
            assert.ok(keys.every(k=>["state","provider_id","lease_until"].includes(k)));
            await rows("update "+table+" set "+keys.map((k,i)=>k+"=$"+(i+1)).join(",")+" where id=$"+(keys.length+1),[...Object.values(values),value]);return {};
          }};}
        };
      },
      async rpc(name,args) {
        if(name==="sync_team_fee_checkout"){
          await rows("select sync_team_fee_checkout($1,$2,$3,$4,$5,$6)",[args.p_id,args.p_session_id,args.p_intent_id,args.p_paid,args.p_refunded_cents,args.p_status]);return {};
        }
        if(name==="claim_season_payment_notification"){
          return {data:(await rows("select claim_season_payment_notification($1) as ok",[args.p_id]))[0].ok};
        }
        throw new Error("Unexpected RPC "+name);
      }
    };
    const mails=[];
    const fakeSend=async (url,opts)=>{
      assert.equal(url,"https://api.resend.com/emails");
      const message=JSON.parse(opts.body);
      assert.deepEqual(message.to,["coach@example.invalid"]);
      assert.match(message.subject,/^\[TEST\]/);
      mails.push({key:opts.headers["Idempotency-Key"],message});
      return {ok:true,json:async()=>({id:"fixture-"+mails.length})};
    };
    for(const plan of [[250,250,250],[375,375],[750],[350,150,250],[350,400]]) {
      const registration=randomUUID(), accountId=randomUUID();
      const email="fixture-"+registration+"@example.invalid";
      await rows("insert into tryout_submissions values($1,'Fixture','Athlete',$2)",[registration,email]);
      await rows("insert into team_fee_accounts(id,registration_id,team_id,season,fee_cents,created_by) values($1,$2,$3,'2027',75000,$4)",[accountId,registration,team,owner]);
      const account=(await rows("select * from team_fee_accounts where id=$1",[accountId]))[0];
      const ledger=()=>rows("select * from team_fee_transactions where account_id=$1",[accountId]);
      let expected=0;
      for(const dollars of plan) {
        const requestId=randomUUID(), cents=dollars*100;
        const input=parsePayment({name:"Fixture Athlete",email,ageGroup:"15U",amount:String(dollars),requestId});
        assert.equal(matchPaymentAccount(input,[{id:registration,parent_email:email,athlete_first_name:"Fixture",athlete_last_name:"Athlete"}],[account]).id,accountId);
        assert.equal((await rows("select register_season_payment_attempt($1,$2,$3,$4,$5) as state",[requestId,input.name,input.email,input.ageGroup,input.cents]))[0].state,"STARTED");
        await rows("select reserve_team_fee_checkout($1,$2,$3,$4)",[requestId,accountId,cents,owner]);
        const session={id:"cs_"+requestId,mode:"payment",currency:"usd",amount_total:cents,client_reference_id:requestId,livemode:false,metadata:{fee_checkout_id:requestId,fee_account_id:accountId},payment_intent:"pi_"+requestId,payment_status:"unpaid",status:"complete"};
        let intentStatus="processing",refund=0;
        const stripe={checkout:{sessions:{retrieve:async()=>session}},paymentIntents:{retrieve:async()=>({status:intentStatus,latest_charge:{disputed:false}})},refunds:{list:async function*(){if(refund)yield {status:"succeeded",amount:refund};}}};
        const before=mails.length;
        let result=await syncCheckoutState(stripe,adapter,session.id,false);
        assert.equal(result.paid,false);
        assert.equal(summarizeAccount(account,await ledger(),"2027-01-11").paid_cents,expected);
        assert.equal((await rows("select * from season_payment_notifications where checkout_id=$1",[requestId])).length,0);
        // A mismatched Stripe amount cannot credit the balance.
        session.amount_total=cents-1;
        await assert.rejects(syncCheckoutState(stripe,adapter,session.id,false),/verification/);
        session.amount_total=cents;
        session.payment_status="paid";intentStatus="succeeded";
        result=await syncCheckoutState(stripe,adapter,session.id,false);
        await dispatchSeasonNotifications(adapter,result.checkoutId,env,fakeSend);
        // Duplicate webhook and duplicate dispatch must not create additional credit or emails.
        await syncCheckoutState(stripe,adapter,session.id,false);
        await dispatchSeasonNotifications(adapter,result.checkoutId,env,fakeSend);
        expected+=cents;
        const summary=summarizeAccount(account,await ledger(),"2027-01-11");
        assert.equal(summary.paid_cents,expected);
        assert.equal(summary.balance_cents,75000-expected);
        assert.equal(mails.length,before+2);
        assert.equal(new Set(mails.map(m=>m.key)).size,mails.length);
        const outbox=await rows("select state,payload from season_payment_notifications where checkout_id=$1",[requestId]);
        assert.equal(outbox.length,2);
        assert.ok(outbox.every(row=>row.state==="SENT"&&row.payload.paid_cents===expected));
        assert.ok(mails.slice(before).every(m=>m.message.text.includes("Remaining balance:")));
        if(expected===75000){
          assert.equal(milestoneProgress(summary,"2027-01-11"),null);
          await assert.rejects(rows("select reserve_team_fee_checkout($1,$2,$3,$4)",[randomUUID(),accountId,100,owner]),/reserve this balance/);
          // A verified refund restores exactly the refunded amount, with no duplicate receipt.
          refund=cents;
          await syncCheckoutState(stripe,adapter,session.id,false);
          await dispatchSeasonNotifications(adapter,result.checkoutId,env,fakeSend);
          assert.equal(summarizeAccount(account,await ledger(),"2027-01-11").balance_cents,cents);
          assert.equal(mails.length,before+2);
        }
      }
    }
    assert.equal(mails.length,22);
  } finally { await sql.close(); }
});
