"use client";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AGE_GROUPS, MILESTONES } from "@/lib/finance/season-payment.mjs";

const field = "min-h-12 rounded-xl border border-white/20 bg-black px-4 py-3 text-base text-white";
export default function PaymentForm({ enabled }: { enabled: boolean }) {
  const [amount, setAmount] = useState("250");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const retry = useRef<{ key: string; fingerprint: string } | null>(null);
  const chosen = amount === "custom" ? custom : amount;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || busy || reviewed) return;
    const fd = new FormData(event.currentTarget);
    const payload = { name: String(fd.get("name")), email: String(fd.get("email")), ageGroup: String(fd.get("ageGroup")), amount: chosen };
    const fingerprint = JSON.stringify(payload);
    if (retry.current?.fingerprint !== fingerprint) retry.current = { key: crypto.randomUUID(), fingerprint };
    setBusy(true); setError("");
    try {
      const result = await fetch("/api/season-payment", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, requestId: retry.current.key }) });
      const body = await result.json();
      if (!result.ok) throw new Error(body.error || "Unable to open checkout.");
      if (body.review) { setReviewed(true); setBusy(false); return; }
      const url = new URL(body.url);
      if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("Invalid checkout URL.");
      window.location.assign(url.href);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to open checkout."); setBusy(false); }
  }
  return <main className="min-h-screen bg-[#050605] px-4 py-8 text-white sm:py-12">
    <div className="mx-auto max-w-xl">
      <Link href="/" className="text-sm font-black uppercase tracking-[0.18em]">DMV <span className="text-lime-300">Attack</span></Link>
      <div className="mt-8 rounded-3xl border border-white/15 bg-white/[0.035] p-5 sm:p-8">
        <p className="text-xs font-black uppercase tracking-widest text-lime-300">2027 7v7 season</p>
        <h1 className="mt-2 text-3xl font-black">Season payments</h1>
        <p className="mt-2 text-sm text-white/70">No account or password needed. Enter the athlete’s registration details and choose what to pay today.</p>
        <div className="my-6 rounded-2xl border border-lime-300/25 bg-lime-300/[0.06] p-4">
          <div className="flex justify-between gap-2"><span>Standard season fee</span><strong className="text-2xl text-lime-300">$750</strong></div>
          <p className="mt-3 text-xs text-white/60">Minimum total paid by each Sunday</p>
          {MILESTONES.map(m => <div key={m.date} className="mt-2 flex justify-between text-sm"><span>{m.label}, 2027</span><strong>${m.cents / 100}</strong></div>)}
          <p className="mt-3 text-xs text-white/65">Pay any amount toward your balance. Approved scholarships or other arrangements still apply.</p>
        </div>
        {!enabled && <p role="status" className="mb-4 rounded-xl border border-amber-300/30 p-3 text-sm text-amber-200">Preview only — real payments are not enabled.</p>}
        {reviewed ? <section role="status" className="rounded-xl border border-lime-300/30 bg-lime-300/10 p-4"><h2 className="font-bold">Details received for coach review</h2><p className="mt-2 text-sm">No payment was taken. DMV Attack will review the details and help you complete payment. Please do not pay a second time until you receive instructions.</p></section> : <form onSubmit={submit} className="grid gap-4">
          <label className="grid gap-2 text-sm font-bold">Athlete’s full name<input name="name" autoComplete="off" required maxLength={150} className={field} /></label>
          <label className="grid gap-2 text-sm font-bold">Parent / guardian registration email<input name="email" type="email" autoComplete="email" required maxLength={254} className={field} /></label>
          <label className="grid gap-2 text-sm font-bold">Age group<select name="ageGroup" required defaultValue="" className={field}><option value="">Choose age group</option>{AGE_GROUPS.map(g => <option key={g}>{g}</option>)}</select></label>
          <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-bold">Payment amount</legend>
            {[["250","$250 — installment"],["375","$375 — half of season fee"],["750","$750 — full season fee"],["custom","Custom amount"]].map(([value, label]) => <label key={value} className={"flex items-center gap-3 rounded-xl border p-3 text-sm " + (amount === value ? "border-lime-300 bg-lime-300/10" : "border-white/15")}><input type="radio" name="paymentAmount" checked={amount === value} onChange={() => setAmount(value)} className="accent-lime-300" />{label}</label>)}
          </fieldset>
          {amount === "custom" && <label className="grid gap-2 text-sm font-bold">Amount ($)<input type="number" inputMode="decimal" min="0.50" max="750" step="0.01" required value={custom} onChange={event => setCustom(event.target.value)} className={field} /></label>}
          <div className="flex items-center justify-between border-t border-white/15 pt-4"><span>Pay today</span><strong className="text-3xl">${(Number(chosen) || 0).toFixed(2)}</strong></div>
          {error && <p role="alert" className="rounded-xl border border-amber-300/30 p-3 text-sm text-amber-200">{error}</p>}
          <button disabled={!enabled || busy} className="min-h-12 rounded-xl bg-lime-300 px-4 py-3 font-black text-black disabled:opacity-50">{busy ? "Opening checkout…" : "Continue to secure payment"}</button>
          <p className="text-center text-xs text-white/60">One-time payment · Secure Stripe checkout</p>
        </form>}
        <p className="mt-5 text-sm text-white/60">Need help? <a href="mailto:dmvattack@gmail.com" className="text-lime-300 underline">Contact DMV Attack</a>.</p>
      </div>
    </div>
  </main>;
}
