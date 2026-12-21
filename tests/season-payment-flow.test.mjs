import test from "node:test";
import assert from "node:assert/strict";
import { parsePayment, milestoneProgress, seasonPaymentMode } from "../lib/finance/season-payment.mjs";
import { summarizeAccount } from "../lib/finance/money.mjs";
import { syncCheckoutState } from "../lib/finance/stripe-sync.mjs";
import { dispatchSeasonNotifications, notificationMessage } from "../lib/finance/season-notifications.mjs";
const env = { VERCEL_ENV:"preview", DMV_SEASON_PAYMENT_PREVIEW:"true", NEXT_PUBLIC_SUPABASE_URL:"https://synthetic.example.test", DMV_SEASON_TEST_DATABASE_URL:"https://synthetic.example.test", STRIPE_SECRET_KEY:"sk_"+"test_fixture_only", STRIPE_WEBHOOK_SECRET:"fixture", DMV_SEASON_PAYMENT_NOTIFICATIONS_ENABLED:"true", DMV_SEASON_PAYMENT_TEST_EMAIL:"coach@example.test", DMV_ATTACK_EMAIL_FROM:"notices@example.test", RESEND_API_KEY:"fixture" };
const account = {id:"athlete-fee",season:"2027",fee_cents:75000,discount_cents:0,due_date:null};
const fields={name:"Example Athlete",email:"parent@example.test",ageGroup:"15U",requestId:"c67cce03-a44e-49a3-82e2-cc265d1cfc0d"};
function setup(amount, previous=0) {
  const cents=parsePayment({...fields,amount}).cents;
  const ledger=previous?[{account_id:account.id,kind:"PAYMENT",amount_cents:previous}]:[];
  const queue=[];
  const link={id:"checkout-"+amount,account_id:account.id,amount_cents:cents,session_id:"cs_fixture"};
  const session={id:link.session_id,metadata:{fee_checkout_id:link.id,fee_account_id:account.id},mode:"payment",currency:"usd",amount_total:cents,client_reference_id:link.id,livemode:false,payment_intent:"pi_fixture",payment_status:"paid",status:"complete"};
  let intentStatus="succeeded";
  const stripe={checkout:{sessions:{retrieve:async()=>session}},paymentIntents:{retrieve:async()=>({status:intentStatus,latest_charge:{disputed:false}})},refunds:{list:async function*(){}}};
  const db={
    from(table) {return {
      select(){return {eq(_,id){return {maybeSingle:async()=>({data:table==="team_fee_checkouts"?link:queue.find(x=>x.id===id)}),then(resolve){return Promise.resolve({data:queue}).then(resolve)}}}}},
      update(values){return {eq:async(_,id)=>{Object.assign(queue.find(x=>x.id===id),values);return {}}}}
    }},
    async rpc(name,args) {
      if(name==="sync_team_fee_checkout") {
        if(args.p_paid && !link.paid){
          link.paid=true;ledger.push({account_id:account.id,kind:"PAYMENT",amount_cents:cents});
          const paid=summarizeAccount(account,ledger,"").paid_cents;
          const payload={...account,athlete:"Example Athlete",team:"15U",parent_email:"parent@example.test",amount_cents:cents,paid_cents:paid,paid_on:"2027-01-11"};
          for(const audience of ["OWNER","PARENT"])queue.push({id:link.id+audience,state:"QUEUED",audience,payload});
        }
        return {};
      }
      if(name==="claim_season_payment_notification"){const row=queue.find(x=>x.id===args.p_id);if(["QUEUED","FAILED"].includes(row.state)){row.state="SENDING";return {data:true}}return {data:false}}
      throw new Error("unexpected rpc");
    }
  };
  const emails=[];
  const send=async(_,opts)=>{emails.push({key:opts.headers["Idempotency-Key"],...JSON.parse(opts.body)});return {ok:true,json:async()=>({id:"mail-"+emails.length})}};
  return {ledger,queue,link,session,stripe,db,emails,send,setIntent:v=>{intentStatus=v}};
}
for(const [amount,previous,expected,remaining,next] of [["250",0,25000,50000,25000],["375",0,37500,37500,12500],["750",0,75000,0,null],["350",0,35000,40000,15000],["150",35000,50000,25000,25000],["400",35000,75000,0,null]]) {
  test("synthetic confirmed checkout "+amount+" after "+previous+" cents: balance and exactly two notices",async()=>{
    const x=setup(amount,previous);
    const result=await syncCheckoutState(x.stripe,x.db,x.session.id,false);
    assert.equal(result.paid,true);
    await dispatchSeasonNotifications(x.db,result.checkoutId,env,x.send);
    await syncCheckoutState(x.stripe,x.db,x.session.id,false);
    await dispatchSeasonNotifications(x.db,result.checkoutId,env,x.send);
    const actual=summarizeAccount(account,x.ledger,"2027-01-11");
    assert.equal(actual.paid_cents,expected);assert.equal(actual.balance_cents,remaining);
    assert.equal(milestoneProgress(actual,"2027-01-11")?.dueCents??null,next);
    assert.equal(x.emails.length,2);assert.equal(new Set(x.emails.map(e=>e.key)).size,2);
    assert.ok(x.emails.every(e=>e.to[0]==="coach@example.test"&&e.text.includes("Remaining balance:")));
  });
}
test("pending, failed and invalid amount never notify or grant credit",async()=>{
  const x=setup("250");x.session.payment_status="unpaid";x.setIntent("processing");
  await syncCheckoutState(x.stripe,x.db,x.session.id,false);
  assert.equal(x.ledger.length,0);assert.equal(x.queue.length,0);
  x.setIntent("requires_payment_method");await syncCheckoutState(x.stripe,x.db,x.session.id,false);
  assert.equal(x.ledger.length,0);
  x.session.amount_total=1;x.session.payment_status="paid";
  await assert.rejects(syncCheckoutState(x.stripe,x.db,x.session.id,false),/verification/);
  assert.equal(x.queue.length,0);
});
test("provider failure retries with same idempotency key; payment stays credited",async()=>{
  const x=setup("250");await syncCheckoutState(x.stripe,x.db,x.session.id,false);
  let key;await assert.rejects(dispatchSeasonNotifications(x.db,x.link.id,env,async(_,opts)=>{key=opts.headers["Idempotency-Key"];throw new Error("timeout")}),/retry/);
  assert.equal(x.queue[0].state,"FAILED");assert.equal(x.ledger.length,1);
  await dispatchSeasonNotifications(x.db,x.link.id,env,x.send);
  assert.equal(x.emails[0].key,key);assert.equal(x.queue[0].state,"SENT");
});
test("disabled configuration cannot send real mail or use production DB in preview",async()=>{
  const x=setup("250");await syncCheckoutState(x.stripe,x.db,x.session.id,false);
  const disabled={...env,NEXT_PUBLIC_SUPABASE_URL:"https://ebinvaxhvzdtjenejesj.supabase.co",DMV_SEASON_TEST_DATABASE_URL:"https://ebinvaxhvzdtjenejesj.supabase.co"};
  assert.equal(seasonPaymentMode(disabled),"disabled");
  await dispatchSeasonNotifications(x.db,x.link.id,disabled,x.send);assert.equal(x.emails.length,0);
  assert.throws(()=>notificationMessage(x.queue[0],disabled));
  assert.equal(seasonPaymentMode({...env,VERCEL_ENV:"production"}),"disabled");
});
