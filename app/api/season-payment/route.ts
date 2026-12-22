import { sameOrigin, privateHeaders } from "@/lib/admin/api";
import { stripeClient, stripeDatabase, assertDmvMerchant } from "@/lib/finance/stripe";
import { allRows } from "@/lib/admin/pagination";
import { parsePayment, matchPaymentAccount, SEASON, seasonPaymentMode } from "@/lib/finance/season-payment.mjs";

export const runtime = "nodejs";
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });
export async function POST(request: Request) {
  // Explicit release gate; no live transactions during staging.
  const mode = seasonPaymentMode(process.env);
  if (mode === "disabled") return response({ error: "Payments are not enabled in this preview." }, 503);
  if (!sameOrigin(request)) return response({ error: "Request origin rejected." }, 403);
  let input: ReturnType<typeof parsePayment>;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return response({ error: "Request too large." }, 413);
    input = parsePayment(JSON.parse(raw));
  } catch { return response({ error: "Check the athlete name, email and payment amount." }, 400); }
  let stage = "merchant";
  try {
    const stripe = stripeClient();
    if (mode === "live") await assertDmvMerchant();
    stage = "database";
    const db = stripeDatabase();
    stage = "intake";
    const intake = await db.rpc("register_season_payment_attempt", { p_id: input.requestId, p_name: input.name, p_email: input.email, p_age_group: input.ageGroup, p_amount_cents: input.cents });
    if (intake.error || !intake.data) return response({ error: "Unable to accept more requests right now. Please try later or contact DMV Attack." }, 429);
    stage = "lookup";
    const [registrations, accounts] = await Promise.all([
      allRows((start, end) => db.from("tryout_submissions").select("id,athlete_first_name,athlete_last_name,parent_email").order("id").range(start,end)),
      allRows((start, end) => db.from("team_fee_accounts").select("id,registration_id,season,created_by").eq("season", SEASON).order("id").range(start,end)),
    ]);
    if (registrations.error || accounts.error) throw new Error("Payment lookup unavailable");
    const account = matchPaymentAccount(input, registrations.data || [], accounts.data || []);
    const { data: existing, error: existingError } = await db.from("team_fee_checkouts").select("*").eq("id", input.requestId).maybeSingle();
    if (existingError) throw new Error("Checkout lookup unavailable");
    const unmatched = existing ? existing.unmatched === true : !account;
    if (existing) {
      if ((!unmatched && existing.account_id !== account?.id) || (unmatched && existing.account_id !== null) || existing.amount_cents !== input.cents ||
          existing.paid || !["OPEN","CREATING"].includes(existing.status) ||
          Date.now() - Date.parse(existing.created_at) > 23 * 60 * 60 * 1000) return response({ error: "This payment link is no longer available. Please reload to start a new request." }, 409);
      if (existing.checkout_url) {
        const session = await stripe.checkout.sessions.retrieve(existing.session_id);
        if (session.status !== "open" || !session.url) return response({ error: "This payment link is no longer available. Please reload to begin again." }, 409);
        return response({ url: session.url });
      }
    }
    if (!unmatched && !account) throw new Error("Payment account changed");
    stage = "reserve";
    const { error: reserved } = unmatched
      ? await db.rpc("reserve_unmatched_season_checkout", { p_id: input.requestId })
      : await db.rpc("reserve_team_fee_checkout", {
        p_id: input.requestId, p_account_id: account!.id, p_amount_cents: input.cents, p_created_by: account!.created_by,
      });
    if (reserved) {
      if (reserved.code === "22023") return response({ error: "This amount exceeds your remaining available balance or a payment is already pending. Select a smaller amount or check your earlier checkout." }, 409);
      throw new Error("Checkout reservation unavailable");
    }
    const origin = mode === "live" ? "https://www.dmvattack.com" : new URL(request.url).origin;
    stage = "stripe-checkout";
    const session = await stripe.checkout.sessions.create({
      mode: "payment", customer_email: input.email, integration_identifier: "dmv-season-hkqvmtpa",
      client_reference_id: input.requestId,
      metadata: { fee_checkout_id: input.requestId, fee_account_id: unmatched ? "unmatched" : account!.id },
      payment_intent_data: { metadata: { fee_checkout_id: input.requestId } },
      line_items: [{ price_data: { currency: "usd", unit_amount: input.cents, product_data: { name: "DMV Attack 2027 season fee" } }, quantity: 1 }],
      success_url: origin + "/payments/return", cancel_url: origin + "/payments/return?canceled=1",
    }, { idempotencyKey: "season-payment-" + input.requestId });
    if (!session.url) throw new Error("Checkout URL unavailable");
    stage = "save";
    const { error: saveError } = await db.from("team_fee_checkouts").update({ session_id: session.id, checkout_url: session.url }).eq("id", input.requestId);
    if (saveError) throw new Error("Checkout could not be saved");
    const ready = await db.from("season_payment_attempts").update({ state: "CHECKOUT", account_id: unmatched ? null : account!.id }).eq("id", input.requestId);
    if (ready.error) throw new Error("Checkout attempt could not be saved");
    return response({ url: session.url });
  } catch (error) {
    // Never log parent details, secrets, provider payloads or checkout URLs.
    const reason = error as { name?: string; code?: string; statusCode?: number };
    console.error("Season checkout failed", { stage, name: reason?.name, code: reason?.code, status: reason?.statusCode });
    return response({ error: "Unable to open checkout. Retry the same details. No payment is taken on this form. Reference: " + stage }, 503);
  }
}
