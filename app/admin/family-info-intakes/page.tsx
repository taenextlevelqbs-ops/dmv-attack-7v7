"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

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
  linked_registration_id: string | null;
  created_at: string;
};
type RosterPlayer = { id: string; athlete_first_name: string; athlete_last_name: string; date_of_birth: string; age_group: string };

const input = "rounded-lg border border-white/25 bg-black px-3 py-2 text-white";
const statusLabel: Record<Intake["review_status"], string> = {
  pending: "Needs review",
  confirmed: "Confirmed and added",
  needs_follow_up: "Follow up",
};

function formatDate(value: string) {
  return new Date(value + "T00:00:00").toLocaleDateString("en-US");
}

export default function FamilyIntakesAdmin() {
  const [rows, setRows] = useState<Intake[]>([]);
  const [roster, setRoster] = useState<RosterPlayer[]>([]);
  const [filter, setFilter] = useState("pending");
  const [search, setSearch] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("Loading submissions…");

  const load = useCallback(async () => {
    setMessage("Loading submissions…");
    try {
      const response = await fetch("/api/admin/family-info-intakes", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load submissions.");
      setRows(result.submissions ?? []);
      setRoster(result.roster ?? []);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load submissions.");
    }
  }, []);

  // This effect starts an async fetch; state updates happen only after the request resolves.\n  // eslint-disable-next-line react-hooks/set-state-in-effect\n  useEffect(() => { void load(); }, [load]);

  async function update(row: Intake, status: Intake["review_status"]) {
    setBusy(row.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/family-info-intakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(status === "confirmed"
          ? { id: row.id, review_status: status, registration_id: selected[row.id] }
          : { id: row.id, review_status: status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update submission.");
      if (status === "confirmed") {
        setRows((current) => current.map((item) => item.id === row.id
          ? { ...item, review_status: status, linked_registration_id: selected[row.id] }
          : item));
      } else {
        setRows((current) => current.map((item) => item.id === row.id ? { ...item, review_status: status } : item));
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update submission.");
    } finally {
      setBusy(null);
    }
  }

  const visible = rows.filter((row) => filter === "all" || row.review_status === filter);
  const rosterMatches = useMemo(() => {
    const q = (value: string) => value.trim().toLowerCase();
    return (row: Intake) => roster.filter((player) => {
      const term = q(search[row.id] || "");
      return !term || [player.athlete_first_name, player.athlete_last_name, player.age_group].some((part) => part.toLowerCase().includes(term));
    });
  }, [roster, search]);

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
      <p className="text-neutral-300">Match each family entry to the correct accepted 2027 roster player. Confirmation adds their numbers and size to the jersey roster. It does not change team placement or player details.</p>
      {message && <p role="status" className="rounded-lg border border-white/20 p-3">{message}</p>}
      {!message && visible.length === 0 && <p className="rounded-lg border border-white/20 p-4">No submissions in this view.</p>}
      <div className="space-y-3">
        {visible.map((row) => {
          const matches = rosterMatches(row);
          const isPending = row.review_status !== "confirmed";
          const linkedPlayer = roster.find((player) => player.id === row.linked_registration_id);
          return <article key={row.id} className="space-y-3 rounded-xl border border-white/20 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-xl font-bold">{row.athlete_first_name} {row.athlete_last_name} <span className="text-lime-300">{row.age_group}</span></h2>
                <p className="text-neutral-300">{row.contact_email} · DOB {formatDate(row.date_of_birth)}</p>
                <p className="text-sm text-neutral-400">Submitted {new Date(row.created_at).toLocaleString()}</p>
                {linkedPlayer && <p className="text-sm text-lime-200">Matched to {linkedPlayer.athlete_first_name} {linkedPlayer.athlete_last_name} · {linkedPlayer.age_group}</p>}
              </div>
              <span className="rounded-full border border-lime-300/50 px-3 py-1 text-sm text-lime-200">{statusLabel[row.review_status]}</span>
            </div>
            <p>Jersey choices: <strong>{row.jersey_choices.join(" → ")}</strong> · Size: <strong>{row.jersey_size}</strong></p>
            {isPending && <>
              <label className="grid max-w-xl gap-2">Find accepted roster player
                <input className={input} value={search[row.id] || ""} onChange={(event) => setSearch((old) => ({ ...old, [row.id]: event.target.value }))} placeholder="Search name or age group" />
              </label>
              <label className="grid max-w-xl gap-2">Confirm the matching player
                <select className={input} value={selected[row.id] || ""} onChange={(event) => setSelected((old) => ({ ...old, [row.id]: event.target.value }))}>
                  <option value="">Select a player</option>
                  {matches.map((player) => <option key={player.id} value={player.id}>{player.athlete_first_name} {player.athlete_last_name} · {player.age_group} · DOB {formatDate(player.date_of_birth)}</option>)}
                </select>
              </label>
              {selected[row.id] && roster.find((player) => player.id === selected[row.id])?.age_group !== row.age_group &&
                <p className="text-amber-200">The submitted age group and roster age group differ. Confirm only after you verify the correct player and team.</p>}
            </>}
            <div className="flex flex-wrap gap-2">
              {isPending && <button disabled={!selected[row.id] || busy === row.id} className="rounded-lg bg-lime-400 px-3 py-2 font-bold text-black disabled:opacity-50" onClick={() => void update(row, "confirmed")}>{busy === row.id ? "Saving…" : "Confirm & add jersey info"}</button>}
              {isPending && <button disabled={busy === row.id} className="rounded-lg border border-white/30 px-3 py-2 disabled:opacity-50" onClick={() => void update(row, "needs_follow_up")}>Needs follow-up</button>}
              {row.review_status !== "pending" && <button disabled={busy === row.id} className="rounded-lg border border-white/30 px-3 py-2 disabled:opacity-50" onClick={() => void update(row, "pending")}>Reset to pending</button>}
            </div>
          </article>;
        })}
      </div>
    </div>
  </main>;
}
