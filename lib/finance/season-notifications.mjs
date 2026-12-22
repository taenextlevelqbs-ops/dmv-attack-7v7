import { milestoneProgress, seasonPaymentMode } from "./season-payment.mjs";
import { formatMoney } from "./money.mjs";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function notificationMessage(row, env) {
  const p = row.payload;
  const testEmail = String(env.DMV_SEASON_PAYMENT_TEST_EMAIL || "").trim();
  const mode = seasonPaymentMode(env);
  if (mode === "disabled") throw new Error("Notifications disabled");
  const recipients = mode === "test" ? [testEmail] : row.audience === "OWNER" ? String(env.DMV_SEASON_PAYMENT_OWNER_EMAILS || "").split(",").map(x=>x.trim()).filter(Boolean) : [String(p.parent_email || "").trim()];
  if (!recipients.length || recipients.some(email=>!emailPattern.test(email))) throw new Error("Notification recipient configuration invalid");
  if (p.unallocated) return { from: env.DMV_ATTACK_EMAIL_FROM, to: recipients,
    subject: (mode === "test" ? "[TEST] " : "") + "DMV Attack — " + (row.audience === "OWNER" ? "Payment received — roster review" : "Payment confirmation"),
    text: ["DMV Attack — payment confirmed", "Athlete entered: " + p.athlete, "Age group: " + p.team, "Payment received: " + formatMoney(p.amount_cents), row.audience === "OWNER" ? "Assign the verified payment to the correct athlete in https://www.dmvattack.com/admin/payments." : "Your payment was received. DMV Attack will confirm the athlete's registration details in the background. Please do not pay this amount again."].join("\n"), reply_to: "dmvattack@gmail.com" };
  const balance = Math.max(0, p.fee_cents - p.discount_cents - p.paid_cents);
  const next = milestoneProgress(p, p.paid_on);
  const text = [
    "DMV Attack — payment confirmed",
    "Athlete: " + p.athlete,
    "Team: " + p.team,
    "Payment received: " + formatMoney(p.amount_cents),
    "Total paid: " + formatMoney(p.paid_cents),
    "Remaining balance: " + formatMoney(balance),
    next ? "Next payment: " + formatMoney(next.dueCents) + " by " + next.date : "No remaining payment due.",
    row.audience === "OWNER" ? "Admin payment ledger: https://www.dmvattack.com/admin/payments" : "For your next installment: https://www.dmvattack.com/payments. Questions? dmvattack@gmail.com.",
  ].join("\n");
  return { from: env.DMV_ATTACK_EMAIL_FROM, to: recipients,
    subject: (mode === "test" ? "[TEST] " : "") + "DMV Attack — " + (row.audience === "OWNER" ? "Payment received" : "Payment confirmation"),
    text, reply_to: "dmvattack@gmail.com" };
}
// Uses the durable outbox and one key per delivery. Stripe retries the signed webhook
// on transient failures. A claim expires if the worker crashes; after 23h review is manual.
export async function dispatchSeasonNotifications(db, checkoutId, env, fetcher = fetch) {
  if (env.DMV_SEASON_PAYMENT_NOTIFICATIONS_ENABLED !== "true" || seasonPaymentMode(env) === "disabled") return;
  if (!env.RESEND_API_KEY || !env.DMV_ATTACK_EMAIL_FROM || (seasonPaymentMode(env) === "test" && !emailPattern.test(env.DMV_SEASON_PAYMENT_TEST_EMAIL || ""))) throw new Error("Notification sandbox configuration required");
  const { data: queue, error } = await db.from("season_payment_notifications").select("*").eq("checkout_id", checkoutId);
  if (error) throw new Error("Notification queue unavailable");
  for (const row of queue || []) {
    if (row.state === "SENT" || row.state === "REVIEW") continue;
    const claim = await db.rpc("claim_season_payment_notification", { p_id: row.id });
    if (claim.error) throw new Error("Notification claim unavailable");
    if (!claim.data) {
      const current = await db.from("season_payment_notifications").select("state").eq("id", row.id).maybeSingle();
      if (current.error || !["SENT","REVIEW"].includes(current.data?.state)) throw new Error("Notification processing; retry");
      continue;
    }
    try {
      const message = notificationMessage(row, env);
      const result = await fetcher("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": "dmv-season-" + row.id },
        signal: AbortSignal.timeout(8000), body: JSON.stringify(message),
      });
      const body = await result.json();
      if (!result.ok || !body.id) throw new Error("Email provider failure");
      const updated = await db.from("season_payment_notifications").update({ state: "SENT", provider_id: body.id, lease_until: null }).eq("id", row.id);
      if (updated.error) throw new Error("Notification delivery state unavailable");
    } catch {
      await db.from("season_payment_notifications").update({ state: "FAILED", lease_until: null }).eq("id", row.id);
      throw new Error("Payment saved; notification retry pending");
    }
  }
}
