import test from "node:test";
import assert from "node:assert/strict";
import { parsePayment, matchPaymentAccount, milestoneProgress } from "../lib/finance/season-payment.mjs";
const input = { name: " Example  Athlete ", email: "PARENT@example.com", ageGroup: "15U", amount: "350", requestId: "c67cce03-a44e-49a3-82e2-cc265d1cfc0d" };
const account = {id:"fee",registration_id:"athlete",season:"2027",fee_cents:75000,discount_cents:0,paid_cents:35000,due_date:null};
test("presets and custom amount use integer cents", () => {
  for (const [amount,cents] of [["250",25000],["375",37500],["750",75000],["350.25",35025],["0.50",50]]) assert.equal(parsePayment({...input,amount}).cents,cents);
  for (const amount of ["0","750.01","-1","3.141","1e2","NaN"]) assert.throws(()=>parsePayment({...input,amount}));
});
test("unique exact normalized roster match; ambiguity is not guessed",()=>{
  const registration={id:"athlete",athlete_first_name:"Example",athlete_last_name:"Athlete",parent_email:"parent@example.com"};
  assert.equal(matchPaymentAccount(parsePayment(input),[registration],[account]),account);
  assert.equal(matchPaymentAccount(parsePayment({...input,email:"wrong@example.com"}),[registration],[account]),null);
  assert.equal(matchPaymentAccount(parsePayment(input),[registration],[account,{...account,id:"duplicate"}]),null);
});
test("cash-flow milestones are cumulative",()=>{
  assert.deepEqual(milestoneProgress(account,"2027-01-11"),{date:"2027-01-24",dueCents:15000,overdue:false});
  assert.deepEqual(milestoneProgress({...account,paid_cents:0},"2027-01-11"),{date:"2027-01-10",dueCents:25000,overdue:true});
  assert.deepEqual(milestoneProgress({...account,paid_cents:50000},"2027-01-25"),{date:"2027-02-07",dueCents:25000,overdue:false});
});
test("scholarships, full payment and approved due date",()=>{
  assert.equal(milestoneProgress({...account,discount_cents:75000},"2027-01-11"),null);
  assert.equal(milestoneProgress({...account,paid_cents:75000},"2027-01-11"),null);
  assert.deepEqual(milestoneProgress({...account,discount_cents:37500},"2027-01-11"),{date:"2027-01-24",dueCents:2500,overdue:false});
  assert.deepEqual(milestoneProgress({...account,due_date:"2027-02-12"},"2027-01-11"),{date:"2027-02-12",dueCents:40000,overdue:false});
});
