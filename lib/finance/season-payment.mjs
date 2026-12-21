export const SEASON = "2027";
export const MILESTONES = [
  { date: "2027-01-10", label: "Jan 10", cents: 25000 },
  { date: "2027-01-24", label: "Jan 24", cents: 50000 },
  { date: "2027-02-07", label: "Feb 7", cents: 75000 },
];
export const AGE_GROUPS = ["10U", "12U/13U", "14U", "15U", "18U"];
const normalizeName = (value) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const normalizeEmail = (value) => value.trim().toLowerCase();
export function parsePayment(input) {
  if (!input || typeof input.name !== "string" || typeof input.email !== "string" ||
      typeof input.amount !== "string" || typeof input.requestId !== "string" ||
      !AGE_GROUPS.includes(input.ageGroup) || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId)) throw new Error("Check your payment details.");
  const name = normalizeName(input.name), email = normalizeEmail(input.email);
  if (name.length < 2 || name.length > 150 || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{1,3}(?:\.\d{1,2})?$/.test(input.amount)) throw new Error("Check your name, email and amount.");
  const [whole, fraction = ""] = input.amount.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (cents < 50 || cents > 75000) throw new Error("Enter an amount from $0.50 to $750.");
  return { name, email, cents, ageGroup: input.ageGroup, requestId: input.requestId };
}
export function matchPaymentAccount(input, registrations, accounts) {
  const ids = new Set(registrations.filter(r => normalizeEmail(r.parent_email || "") === input.email &&
    normalizeName([r.athlete_first_name, r.athlete_last_name].join(" ")) === input.name).map(r => r.id));
  const matches = accounts.filter(a => a.season === SEASON && ids.has(a.registration_id));
  return matches.length === 1 ? matches[0] : null;
}
export function milestoneProgress(account, today) {
  const total = Math.max(0, account.fee_cents - account.discount_cents);
  const paid = Math.max(0, account.paid_cents);
  if (account.season !== SEASON || total === 0 || paid >= total) return null;
  const stages = account.due_date ? [{ date: account.due_date, cents: total }] :
    MILESTONES.map(m => ({ date: m.date, cents: Math.min(total, m.cents) }));
  if (!account.due_date && total > 75000) stages[stages.length - 1].cents = total;
  const stage = stages.find(s => s.cents > paid);
  return stage ? { date: stage.date, dueCents: stage.cents - paid, overdue: stage.date < today } : null;
}

export function isSeasonPreviewEnabled(env) {
  const database = env.NEXT_PUBLIC_SUPABASE_URL || "";
  return env.DMV_SEASON_PAYMENT_PREVIEW === "true" && env.VERCEL_ENV !== "production" &&
    /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY || "") && Boolean(env.STRIPE_WEBHOOK_SECRET) &&
    Boolean(database) && !database.includes("ebinvaxhvzdtjenejesj") && database === env.DMV_SEASON_TEST_DATABASE_URL;
}

export function seasonPaymentMode(env) {
  if (isSeasonPreviewEnabled(env)) return "test";
  if (env.VERCEL_ENV === "production" && env.DMV_SEASON_PAYMENT_LIVE_ENABLED === "true" &&
      /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY || "") &&
      env.NEXT_PUBLIC_SUPABASE_URL === "https://ebinvaxhvzdtjenejesj.supabase.co" &&
      Boolean(env.STRIPE_WEBHOOK_SECRET)) return "live";
  return "disabled";
}
