import { sameOrigin, privateHeaders } from "@/lib/admin/api";
import { stripeClient, stripeDatabase } from "@/lib/finance/stripe";
import { allRows } from "@/lib/admin/pagination";
import { parsePayment, matchPaymentAccount, SEASON, seasonPaymentMode } from "@/lib/finance/season-payment.mjs";

export const runtime = "nodejs";
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });
export async function POST(request: Request) {
  // Explicit release gate; no live transactions during staging.
  const mode = seasonPaymentMode(process.env);
  if (mode === "disabled") return response({ error: "Payments are not enabled in this preview." }, 503);
  if (!sameOrigin(request)) return response({ error: "Request origin rejected." }, 403);
  let input;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return response({ error: "Request too large." }, 413);
    input = parsePayment(JSON.parse(raw));
  } catch { return response({ error: "Check the athlete name, email and payment amount." }, 400); }
  try {
    const stripe = stripeClient();
    const merchant = await stripe.accounts.retrieve();
    if (mode === "live" && merchant.id !== "acct_1USpgw2ZnGkv2i6r") throw new Error("DMV Attack merchant mismatch");
    const db = stripeDatabase();
    const intake = await db.rpc("register_season_payment_attempt", { p_id: input.requestId, p_name: input.name, p_email: input.email, p_age_group: input.ageGroup, p_amount_cents: input.cents });
    if (intake.error || !intake.data) return response({ error: "Unable to accept more requests right now. Please try later or contact DMV Attack." }, 429);
    if (intake.data === "REVIEW") return response({ review: true });
    async function review() {
      const result = await db.from("season_payment_attempts").update({ state: "REVIEW" }).eq("id", input.requestId).eq("state", "STARTED");
      if (result.error) return response({ error: "Unable to save request; please try again." }, 503);
      return response({ review: true });
    }
    const [registrations, accounts] = await Promise.all([
      allRows((start, end) => db.from("tryout_submissions").select("id,athlete_first_name,athlete_last_name,parent_email").order("id").range(start,end)),
      allRows((start, end) => db.from("team_fee_accounts").select("id,registration_id,season,created_by").eq("season", SEASON).order("id").range(start,end)),
    ]);
    if (registrations.error || accounts.error) throw new Error("Payment lookup unavailable");
    const account = matchPaymentAccount(input, registrations.data || [], accounts.data || []);
    if (!account) return await review();
    const { data: existing, error: existingError } = await db.from("team_fee_checkouts").select("*").eq("id", input.requestId).maybeSingle();
    if (existingError) throw new Error("Checkout lookup unavailable");
    if (existing) {
      if (existing.account_id !== account.id || existing.amount_cents !== input.cents ||
          existing.paid || !["OPEN","CREATING"].includes(existing.status) ||
          Date.now() - Date.parse(existing.created_at) > 23 * 60 * 60 * 1000) return response({ error: "This payment link is no longer available. Please reload to start a new request." }, 409);
      if (existing.checkout_url) {
        const session = await stripe.checkout.sessions.retrieve(existing.session_id);
        if (session.status !== "open" || !session.url) return response({ error: "This payment link is no longer available. Please reload to begin again." }, 409);
        return response({ url: session.url });
      }
    }
    const { error: reserved } = await db.rpc("reserve_team_fee_checkout", {
      p_id: input.requestId, p_account_id: account.id, p_amount_cents: input.cents, p_created_by: account.created_by,
    });
    if (reserved) return review();
    const origin = mode === "live" ? "https://www.dmvattack.com" : new URL(request.url).origin;
    const session = await stripe.checkout.sessions.create({
      mode: "payment", customer_email: input.email, integration_identifier: "dmv-season-hkqvmtpa",
      client_reference_id: input.requestId,
      metadata: { fee_checkout_id: input.requestId, fee_account_id: account.id },
      payment_intent_data: { metadata: { fee_checkout_id: input.requestId } },
      line_items: [{ price_data: { currency: "usd", unit_amount: input.cents, product_data: { name: "DMV Attack 2027 season fee" } }, quantity: 1 }],
      success_url: origin + "/payments/return", cancel_url: origin + "/payments/return?canceled=1",
    }, { idempotencyKey: "season-payment-" + input.requestId });
    if (!session.url) throw new Error("Checkout URL unavailable");
    const { error: saveError } = await db.from("team_fee_checkouts").update({ session_id: session.id, checkout_url: session.url }).eq("id", input.requestId);
    if (saveError) throw new Error("Checkout could not be saved");
    const ready = await db.from("season_payment_attempts").update({ state: "CHECKOUT", account_id: account.id }).eq("id", input.requestId);
    if (ready.error) throw new Error("Checkout attempt could not be saved");
    return response({ url: session.url });
  } catch {
    return response({ error: "Unable to open checkout. Retry the same details. No payment is taken on this form." }, 503);
  }
}
