"use client";

import { FormEvent, useState } from "react";

const field = "w-full rounded-lg border border-white/30 bg-black px-3 py-3 text-white";
const button = "w-full rounded-lg bg-lime-400 px-4 py-3 font-bold text-black disabled:opacity-60";

const tournaments = [
  ["Feb 27–28, 2027", "Duel in the DMV", "Upper Marlboro, MD"],
  ["Mar 13–14, 2027", "Music City Mayhem", "Murfreesboro, TN"],
  ["Mar 20–21, 2027", "Football City Clash", "Rock Hill, SC"],
  ["Apr 3–4, 2027", "Virginia Frenzy", "Gainesville, VA"],
  ["Apr 10–11, 2027", "PA Classic", "West Bradford Township, PA"],
  ["May 1–2, 2027", "National Championship", "Indianapolis, IN"],
];

export default function FamilyInfoIntake() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true);
    setMessage("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    try {
      const response = await fetch("/api/family-info-intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn’t save your information. Please try again.");
      setMessage(result.message || "Information saved for coach review.");
      formElement.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn’t save your information. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-6">
    <p className="text-neutral-300">Enter the athlete’s information and jersey preferences below. You can submit this form even if the email or birthday is different from the tryout registration. A coach will review and confirm the athlete’s team placement.</p>

    {message && <p role="status" aria-live="polite" className="rounded-lg border border-lime-400/50 bg-lime-400/10 p-4 text-lime-100">{message}</p>}

    <form onSubmit={submit} className="grid gap-4 rounded-xl border border-white/20 bg-white/[0.03] p-4">
      <label className="grid gap-2">Athlete’s first name
        <input className={field} name="first_name" autoComplete="given-name" maxLength={60} required />
      </label>
      <label className="grid gap-2">Athlete’s last name
        <input className={field} name="last_name" autoComplete="family-name" maxLength={60} required />
      </label>
      <label className="grid gap-2">Email used on tryout registration (or your best email for updates)
        <input className={field} name="contact_email" type="email" autoComplete="email" maxLength={254} required />
      </label>
      <label className="grid gap-2">Athlete’s date of birth
        <input className={field} name="date_of_birth" type="date" required />
      </label>
      <label className="grid gap-2">Age group
        <select className={field} name="age_group" defaultValue="" required>
          <option value="" disabled>Select age group</option>
          {["12U", "13U", "14U", "15U", "18U"].map((group) => <option key={group}>{group}</option>)}
        </select>
      </label>
      <fieldset className="grid gap-3">
        <legend className="font-semibold">Jersey number choices, in order</legend>
        {[1, 2, 3].map((rank) => <label key={rank} className="grid gap-2">Choice {rank}
          <input className={field} name={"choice" + rank} type="number" inputMode="numeric" min="0" max="99" required />
        </label>)}
        <p className="text-sm text-neutral-400">Choose three different numbers. Coaches will confirm the final number.</p>
      </fieldset>
      <label className="grid gap-2">Jersey size
        <select className={field} name="jersey_size" defaultValue="" required>
          <option value="" disabled>Select size</option>
          {["YXS","YS","YM","YL","YXL","AS","AM","AL","AXL","A2XL","A3XL","A4XL"].map((size) =>
            <option key={size} value={size}>{({YXS:"Youth XS",YS:"Youth Small",YM:"Youth Medium",YL:"Youth Large",YXL:"Youth XL",AS:"Adult Small",AM:"Adult Medium",AL:"Adult Large",AXL:"Adult XL",A2XL:"Adult 2XL",A3XL:"Adult 3XL",A4XL:"Adult 4XL"} as Record<string,string>)[size]}</option>)}
        </select>
        <span className="text-sm text-neutral-400">Jerseys have a close, compression-style fit.</span>
      </label>
      <label aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">Leave this field empty
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <button className={button} disabled={busy}>{busy ? "Saving…" : "Save athlete information"}</button>
      <p className="text-sm text-neutral-400">This saves the information for coach review. If details don’t match the tryout form, that’s okay—your submission is still saved and a coach will confirm it.</p>
    </form>

    <section className="space-y-3 rounded-xl border border-white/20 p-4">
      <h2 className="text-xl font-bold text-lime-300">Practice details</h2>
      <p><strong>Sunday, December 20, 2026 · Weather permitting</strong></p>
      <ul className="list-inside list-disc text-neutral-300">
        <li>12U, 13U, and 14U: 2:00–3:00 p.m.</li>
        <li>15U and 18U: 3:00–4:15 p.m.</li>
      </ul>
      <p>Independence High School · <a className="underline" href="https://www.google.com/maps/search/?api=1&amp;query=23115+Learning+Circle+Ashburn+VA+20148">23115 Learning Circle, Ashburn, VA 20148</a></p>
    </section>

    <details className="rounded-xl border border-white/20 p-4">
      <summary className="cursor-pointer font-bold text-lime-300">2027 tournament schedule</summary>
      <ul className="mt-3 divide-y divide-white/20">
        {tournaments.map(([dates, name, location]) => <li key={name} className="py-3">
          <p className="font-semibold text-lime-300">{dates}</p><p className="font-semibold">{name}</p><p className="text-neutral-300">{location}</p>
        </li>)}
      </ul>
    </details>
  </div>;
}
