"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export type OfficialTeam = { id: string; name: string; age_group: string };

export default function AcceptDraftGuest({ guest, teams, disabled }: {
  guest: { id: string; name: string; parent_email: string | null };
  teams: OfficialTeam[];
  disabled: boolean;
}) {
  const [teamId, setTeamId] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const team = teams.find(item => item.id === teamId);
    if (disabled || saving || !team || !guest.parent_email) return;
    if (!window.confirm(`Accept ${guest.name} onto the official ${team.name} roster and email ${guest.parent_email}?`)) return;

    setSaving(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/admin/rosters/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft_guest_id: guest.id, team_id: team.id }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Couldn’t accept this player.");
      const emailNotice = result.email === "sent" ? "Congratulations email sent."
        : result.email === "already_sent" ? "Congratulations email was already sent."
        : result.email === "already_processing" ? "The email is processing. Check the notification log for delivery status."
        : "Email has not been sent. Check the notification log before contacting the family.";
      setNotice(`Added to the official ${team.name} roster. ${emailNotice}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t accept this player.");
    } finally {
      setSaving(false);
    }
  }

  return <details className="mt-3 rounded-xl border border-white/20 p-3">
    <summary className="cursor-pointer font-bold text-lime-300">Add to official roster</summary>
    <form onSubmit={submit} className="mt-3">
      <label className="block text-sm font-bold">Official team for {guest.name}
        <select required value={teamId} onChange={event => setTeamId(event.target.value)}
          disabled={disabled || saving} className="mt-1 w-full rounded-lg border border-white/25 bg-black p-2 text-base">
          <option value="" disabled>Choose team</option>
          {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select>
      </label>
      <button type="submit" disabled={disabled || saving || !teamId || !guest.parent_email}
        className="mt-2 rounded-xl bg-lime-400 px-3 py-2 text-sm font-bold text-black disabled:opacity-50">
        {saving ? "Accepting…" : "Accept and send email"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="mt-2 text-sm text-white/85">{notice} <Link href="/admin/teams" className="underline">View Teams & Rosters</Link></p>}
    </form>
  </details>;
}
