import { isLiveStripeKey } from "./stripe-key.mjs";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured");
  if (process.env.VERCEL_ENV === "production" && !isLiveStripeKey(key))
    throw new Error("Production requires a live Stripe key; test in a separate preview database");
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 20000 });
}
export async function assertDmvMerchant() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Missing Stripe key");
  // Authenticated account lookup, not a connected-account lookup. Fail closed on permission/error.
  // A restricted key can operate Checkout yet be denied the Account endpoint.
  // Never fall back on a positive identity mismatch. A previously verified
  // completed live session is account-scoped and can prove the same identity.
  let response: Response | undefined;
  try {
    response = await fetch("https://api.stripe.com/v1/account", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(5000) });
  } catch { /* network failure: independently verify the account below */ }
  if (response?.ok) {
    if ((await response.json()).id !== "acct_1USpgw2ZnGkv2i6r") throw new Error("DMV Attack merchant mismatch");
    return;
  }
  const proof = process.env.DMV_STRIPE_ACCOUNT_PROOF_SESSION;
  if (!proof?.startsWith("cs_live_")) throw new Error("DMV Attack merchant verification unavailable");
  const session = await stripeClient().checkout.sessions.retrieve(proof);
  if (session.id !== proof || !session.livemode || session.status !== "complete")
    throw new Error("DMV Attack merchant verification failed");
}
export function stripeDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Database is not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

import { syncCheckoutState } from "./stripe-sync.mjs";
import { seasonPaymentMode } from "./season-payment.mjs";
import { dispatchSeasonNotifications } from "./season-notifications.mjs";
export async function syncCheckout(stripe: Stripe, sessionId: string) {
  if (seasonPaymentMode(process.env) === "live") await assertDmvMerchant();
  const db = stripeDatabase();
  const result = await syncCheckoutState(stripe, db, sessionId, isLiveStripeKey(process.env.STRIPE_SECRET_KEY));
  if (result?.paid) await dispatchSeasonNotifications(db, result.checkoutId, process.env);
  return result;
}
