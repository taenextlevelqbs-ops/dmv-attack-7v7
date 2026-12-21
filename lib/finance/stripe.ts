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
  const response = await fetch("https://api.stripe.com/v1/account", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (!response.ok || (await response.json()).id !== "acct_1USpgw2ZnGkv2i6r") throw new Error("DMV Attack merchant mismatch");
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
