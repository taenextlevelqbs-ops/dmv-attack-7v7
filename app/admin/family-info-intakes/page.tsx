"use client";

import { useCallback, useEffect, useState } from "react";

type Intake = {
  id: string;
  athlete_first_name: string;
  athlete_last_name: string;
  contact_email: string;
  date_of_birth: string;
  age_group: string;
  jersey_choices: number[];
  jersey_size: string;
  review_status: "pending" | "confirmed" | "needs_follow_up";
  created_at: string;
};

const input = "rounded-lg border border-white/25 bg-black px-3 py-2 text-white";
const statusLabel: Record<Intake["review_status"], string> = {
  pending: "Needs review",
  confirmed: "Confirmed",
  needs_follow_up: "Follow up",
};

export default function FamilyIntakesAdmin() {
  const [rows, setRows] = useState<Intake[]>([]);
  const [filter, setFilter] = useState("pending");
  const [message, setMessage] = useState("Loading submissions…");

  const load = useCallback(async () => {
    setMessage("Loading submissions…");
    try {
      const response = await fetch("/api/admin/family-info-intakes", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load submissions.");
      setRows(result.submissions ?? []);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load submissions.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function update(row: Intake, status: Intake["review_status"]) {
    setMessage("");
    try {
      const response = await fetch("/api/admin/family-info-intakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, review_status: status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update submission.");
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, review_status: status } : item));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update submission.");
    }
  }

  const visible = rows.filter((row) => filter === "all" || row.review_status === filter);

  return <main className="min-h-screen bg-black px-4 py-8 text-white">
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm uppercase tracking-widest text-lime-300">DMV Attack coaches</p><h1 className="text-3xl font-black">Family information submissions</h1></div>
        <div className="flex gap-2">
          <select className={input} value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter submissions">
            <option value="pending">Needs review</option><option value="confirmed">Confirmed</option><option value="needs_follow_up">Follow up</option><option value="all">All</option>
          </select>
          <button className="rounded-lg border border-white/30 px-3 py-2" onClick={() => void load()}>Refresh</button>
        </div>
      </div>
      <p className="text-neutral-300">These entries are not automatically attached to a roster record. Confirm the athlete’s registration and team before updating the official roster.</p>
      {message && <p role="status" className="rounded-lg border border-white/20 p-3">{message}</p>}
      {!message && visible.length === 0 && <p className="rounded-lg border border-white/20 p-4">No submissions in this view.</p>}
      <div className="space-y-3">
        {visible.map((row) => <article key={row.id} className="space-y-3 rounded-xl border border-white/20 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-xl font-bold">{row.athlete_first_name} {row.athlete_last_name} <span className="text-lime-300">{row.age_group}</span></h2>
              <p className="text-neutral-300">{row.contact_email} · DOB {new Date(row.date_of_birth + "T00:00:00").toLocaleDateString("en-US")}</p>
              <p className="text-sm text-neutral-400">Submitted {new Date(row.created_at).toLocaleString()}</p>
            </div>
            <span className="rounded-full border border-lime-300/50 px-3 py-1 text-sm text-lime-200">{statusLabel[row.review_status]}</span>
          </div>
          <p>Jersey choices: <strong>{row.jersey_choices.join(" → ")}</strong> · Size: <strong>{row.jersey_size}</strong></p>
          <div className="flex flex-wrap gap-2">
            <button className="rounded-lg bg-lime-400 px-3 py-2 font-bold text-black" onClick={() => void update(row, "confirmed")}>Mark confirmed</button>
            <button className="rounded-lg border border-white/30 px-3 py-2" onClick={() => void update(row, "needs_follow_up")}>Needs follow-up</button>
            <button className="rounded-lg border border-white/30 px-3 py-2" onClick={() => void update(row, "pending")}>Reset to pending</button>
          </div>
        </article>)}
      </div>
    </div>
  </main>;
}
