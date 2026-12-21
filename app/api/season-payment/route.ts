import { sameOrigin, privateHeaders } from "@/lib/admin/api";
import { stripeClient, stripeDatabase } from "@/lib/finance/stripe";
import { allRows } from "@/lib/admin/pagination";
import { parsePayment, matchPaymentAccount, SEASON } from "@/lib/finance/season-payment.mjs";

export const runtime = "nodejs";
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });
const review = () => response({ error: "We couldn't safely open checkout with those details and amount. Check the registration email and amount, or email dmvattack@gmail.com for help. No payment was taken." }, 409);
export async function POST(request: Request) {
  // Fail closed in production; do not touch live Stripe or the existing DMV Attack database.
  const key = process.env.STRIPE_SECRET_KEY || "";
  const database = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  if (process.env.DMV_SEASON_PAYMENT_PREVIEW !== "true" || process.env.VERCEL_ENV === "production" ||
      !/^(sk|rk)_test_/.test(key) || !process.env.STRIPE_WEBHOOK_SECRET ||
      !database || database.includes("ebinvaxhvzdtjenejesj") ||
      database !== process.env.DMV_SEASON_TEST_DATABASE_URL)
    return response({ error: "Payments are not enabled in this preview." }, 503);
  if (!sameOrigin(request)) return response({ error: "Request origin rejected." }, 403);
  let input;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return response({ error: "Request too large." }, 413);
    input = parsePayment(JSON.parse(raw));
  } catch { return response({ error: "Check the athlete name, email and payment amount." }, 400); }
  try {
    const db = stripeDatabase();
    const [registrations, accounts] = await Promise.all([
      allRows((start, end) => db.from("tryout_submissions").select("id,athlete_first_name,athlete_last_name,parent_email").order("id").range(start,end)),
      allRows((start, end) => db.from("team_fee_accounts").select("id,registration_id,season,created_by").eq("season", SEASON).order("id").range(start,end)),
    ]);
    if (registrations.error || accounts.error) throw new Error("Payment lookup unavailable");
    const account = matchPaymentAccount(input, registrations.data || [], accounts.data || []);
    if (!account) return review();
    const { data: existing, error: existingError } = await db.from("team_fee_checkouts").select("*").eq("id", input.requestId).maybeSingle();
    if (existingError) throw new Error("Checkout lookup unavailable");
    if (existing) {
      if (existing.account_id !== account.id || existing.amount_cents !== input.cents ||
          existing.paid || !["OPEN","CREATING"].includes(existing.status) ||
          Date.now() - Date.parse(existing.created_at) > 25 * 60 * 1000) return review();
      if (existing.checkout_url) return response({ url: existing.checkout_url });
    }
    const { error: reserved } = await db.rpc("reserve_team_fee_checkout", {
      p_id: input.requestId, p_account_id: account.id, p_amount_cents: input.cents, p_created_by: account.created_by,
    });
    if (reserved) return review();
    const stripe = stripeClient();
    const origin = new URL(request.url).origin;
    const session = await stripe.checkout.sessions.create({
      mode: "payment", allowed_payment_method_types: ["card"], customer_email: input.email,
      client_reference_id: input.requestId,
      metadata: { fee_checkout_id: input.requestId, fee_account_id: account.id },
      payment_intent_data: { metadata: { fee_checkout_id: input.requestId } },
      line_items: [{ price_data: { currency: "usd", unit_amount: input.cents, product_data: { name: "DMV Attack 2027 season fee" } }, quantity: 1 }],
      success_url: origin + "/payments/return", cancel_url: origin + "/payments/return?canceled=1",
    }, { idempotencyKey: "season-payment-" + input.requestId });
    if (!session.url) throw new Error("Checkout URL unavailable");
    const { error: saveError } = await db.from("team_fee_checkouts").update({ session_id: session.id, checkout_url: session.url }).eq("id", input.requestId);
    if (saveError) throw new Error("Checkout could not be saved");
    return response({ url: session.url });
  } catch {
    return response({ error: "Unable to open checkout. Retry the same details. No payment is taken on this form." }, 503);
  }
}
