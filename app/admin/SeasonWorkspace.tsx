"use client";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import SignOutButton from "./SignOutButton";
import type { Registration, SeasonData } from "./season-data";

type JerseyIntake = {
  id: string;
  athlete_first_name: string;
  athlete_last_name: string;
  age_group: string;
  jersey_choices: number[];
  jersey_size: string;
  review_status: string;
  created_at: string;
};
type WorkspaceData = SeasonData & { jersey_intakes?: JerseyIntake[] | null };

function completeJersey(choices?: number[], size?: string | null) {
  return choices?.length === 3 && Boolean(size?.trim());
}

function testAthlete(first: string, last: string) {
  return /\b(test|demo|sample)\b/i.test(first + " " + last);
}

const jerseySizes: Record<string, string> = {
  YXS: "Youth XS", YS: "Youth S", YM: "Youth M", YL: "Youth L", YXL: "Youth XL",
  AS: "Adult S", AM: "Adult M", AL: "Adult L", AXL: "Adult XL",
  A2XL: "Adult 2XL", A3XL: "Adult 3XL", A4XL: "Adult 4XL",
};

const button = "inline-flex min-h-12 items-center justify-center rounded-xl border border-white/20 px-4 py-3 text-xs font-bold transition hover:border-lime-400 focus-visible:outline-lime-400";
const panel = "rounded-2xl border border-white/15 bg-white/[0.035] p-5";
const divisions = ["10U", "12U", "14U", "15U", "18U Green", "18U Yellow"];

type SavedJersey = NonNullable<Registration["jersey"]>;

function ManualJerseyEntry({ players, rosters, onSaved }: {
  players: Registration[];
  rosters: Map<string, string[]>;
  onSaved: (id: string, jersey: SavedJersey) => void;
}) {
  const [id, setId] = useState("");
  const [choices, setChoices] = useState(["", "", ""]);
  const [size, setSize] = useState("");
  const [version, setVersion] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const player = players.find(row => row.id === id);
  const locked = player?.jersey?.final_number != null;
  const stale = Boolean(player && (player.jersey?.updated_at ?? null) !== version);
  const fields = "min-h-11 rounded-lg border border-white/25 bg-black px-3 py-2 text-sm text-white";
  const selectPlayer = (nextId: string) => {
    const selected = players.find(row => row.id === nextId);
    setId(nextId);
    setChoices([0, 1, 2].map(index => selected?.jersey?.choices?.[index]?.toString() ?? ""));
    setSize(selected?.jersey?.jersey_size ?? "");
    setVersion(selected?.jersey?.updated_at ?? null);
    setMessage("");
    setFailed(false);
  };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!player || locked || stale || saving) return;
    setSaving(true);
    setFailed(false);
    setMessage("");
    try {
      const response = await fetch("/api/admin/jersey-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration_id: player.id, choices: choices.map(Number), jersey_size: size, updated_at: version }),
      });
      const result = await response.json();
      if (!response.ok || !result.jersey) throw new Error(result.error || "Couldn’t save jersey preferences.");
      onSaved(player.id, result.jersey);
      setVersion(result.jersey.updated_at);
      setMessage(`Saved jersey preferences for ${player.athlete_first_name} ${player.athlete_last_name}.`);
    } catch (err) {
      setFailed(true);
      setMessage(err instanceof Error ? err.message : "Couldn’t save jersey preferences.");
    } finally {
      setSaving(false);
    }
  }

  return <section id="manual-jersey-entry" aria-labelledby="manual-jersey-title" className={panel + " mb-6 scroll-mt-6"}>
    <h2 id="manual-jersey-title" className="text-xl font-black">Enter jersey preferences</h2>
    <p className="mt-2 text-sm text-white/65">Use this when a family sends jersey preferences by text or email. Saved choices appear on the roster below.</p>
    <form onSubmit={save} className="mt-4 space-y-4">
      <label className="grid gap-1 text-sm">Roster player
        <select className={fields} value={id} onChange={event => selectPlayer(event.target.value)} required disabled={saving}>
          <option value="">Choose a player</option>
          {players.map(row => <option key={row.id} value={row.id}>{row.athlete_first_name} {row.athlete_last_name} · {rosters.get(row.id)?.join(", ")} · {row.tryout_id}</option>)}
        </select>
      </label>
      {player && <fieldset disabled={saving || locked || stale} className="grid gap-3 sm:grid-cols-4 disabled:opacity-60">
        <legend className="sr-only">Ranked jersey preferences</legend>
        {choices.map((choice, index) => <label key={index} className="grid gap-1 text-sm">
          {index === 0 ? "First choice" : index === 1 ? "Second choice" : "Third choice"}
          <input className={fields} type="text" inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2} value={choice}
            onChange={event => setChoices(previous => previous.map((value, i) => i === index ? event.target.value : value))} required />
        </label>)}
        <label className="grid gap-1 text-sm">Jersey size
          <select className={fields} value={size} onChange={event => setSize(event.target.value)} required>
            <option value="">Choose a size</option>
            {Object.entries(jerseySizes).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
      </fieldset>}
      {locked && <p className="text-sm text-amber-200">This player already has a final jersey number. Their preferences are locked.</p>}
      {stale && !locked && <button type="button" className={button} onClick={() => selectPlayer(id)}>Load newer saved preferences</button>}
      <button type="submit" className={button + " border-lime-400/60 text-lime-300 disabled:opacity-50"} disabled={!player || locked || stale || saving}>
        {saving ? "Saving…" : "Save jersey preferences"}
      </button>
      {message && <p role={failed ? "alert" : "status"} className={failed ? "text-sm text-amber-200" : "text-sm text-lime-200"}>{message}</p>}
    </form>
  </section>;
}

export default function SeasonWorkspace({ name, owner, directory = false, jerseys = false }: { name: string; owner: boolean; directory?: boolean; jerseys?: boolean }) {
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [division, setDivision] = useState("");
  const [status, setStatus] = useState("");
  const [path, setPath] = useState("");
  const [submittedOnly, setSubmittedOnly] = useState(jerseys);
  const load = useCallback((signal?: AbortSignal) => {
    return fetch(jerseys ? "/api/admin/command-center?view=jerseys" : "/api/admin/command-center", { cache: "no-store", signal })
      .then(async response => {
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || "Unable to load season records");
        return json;
      })
      .then(json => { if (!signal?.aborted) { setData(json); setError(""); } })
      .catch((e: unknown) => {
        if (signal?.aborted) return;
        setData(null); setError(e instanceof Error ? e.message : "Unable to load season records");
      })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, [jerseys]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  // Refresh expiring private image links while the admin stays open.
  useEffect(() => {
    const timer = window.setInterval(() => { void load(); }, jerseys ? 60_000 : 45 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [load, jerseys]);
  const [team, setTeam] = useState("");
  const [position, setPosition] = useState("");
  const [sort, setSort] = useState("name");
  const rosterByRegistration = useMemo(() => {
    const teams = new Map(data?.teams?.map(row => [row.id, row.name]));
    const roster = new Map<string, string[]>();
    for (const assignment of data?.assignments ?? []) {
      const name = teams.get(assignment.team_id);
      if (!name || !["ACCEPTED", "ACTIVE"].includes(assignment.roster_status)) continue;
      const names = roster.get(assignment.tryout_submission_id) ?? [];
      if (!names.includes(name)) names.push(name);
      roster.set(assignment.tryout_submission_id, names);
    }
    return roster;
  }, [data]);
  const positions = useMemo(() => [...new Set((data?.registrations ?? [])
    .flatMap(row => [row.primary_position, row.secondary_position])
    .flatMap(value => value?.trim() ? [value.trim()] : []))].sort(), [data]);
  const acceptedRosterIds = useMemo(() => new Set(rosterByRegistration.keys()), [rosterByRegistration]);
  const jerseyEntryPlayers = useMemo(() => !jerseys ? [] : (data?.registrations ?? [])
    .filter(row => acceptedRosterIds.has(row.id) && !testAthlete(row.athlete_first_name, row.athlete_last_name))
    .sort((a, b) => a.athlete_last_name.localeCompare(b.athlete_last_name) || a.athlete_first_name.localeCompare(b.athlete_first_name)),
  [acceptedRosterIds, data, jerseys]);
  const nameSearch = search.trim().toLowerCase();
  const pendingJerseyForms = (data?.jersey_intakes ?? [])
    .filter(row => completeJersey(row.jersey_choices, row.jersey_size) &&
      !testAthlete(row.athlete_first_name, row.athlete_last_name) &&
      (row.athlete_first_name + " " + row.athlete_last_name).toLowerCase().includes(nameSearch))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const unrosteredJerseyForms = (data?.registrations ?? []).filter(row =>
    data?.assignments && !acceptedRosterIds.has(row.id) && completeJersey(row.jersey?.choices, row.jersey?.jersey_size) &&
    !testAthlete(row.athlete_first_name, row.athlete_last_name) &&
    (row.athlete_first_name + " " + row.athlete_last_name).toLowerCase().includes(nameSearch));
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rows = (data?.registrations ?? []).filter(r => {
      const haystack = [r.athlete_first_name, r.athlete_last_name, r.tryout_id, r.id, r.parent_email, r.parent_guardian_name, r.linked_family_id, r.linked_athlete_id, r.school].join(" ").toLowerCase();
      return (!jerseys || (acceptedRosterIds.has(r.id) && !testAthlete(r.athlete_first_name, r.athlete_last_name)))
        && (!submittedOnly || completeJersey(r.jersey?.choices, r.jersey?.jersey_size))
        && (!term || haystack.includes(term))
        && (!division || r.age_group === division)
        && (!team || rosterByRegistration.get(r.id)?.includes(team))
        && (!position || [r.primary_position?.trim(), r.secondary_position?.trim()].includes(position))
        && (!status || r.status === status)
        && (!path || (path === "invited" ? r.referral_source === "Direct Invitation" : r.referral_source !== "Direct Invitation"));
    });
    if (!directory) return rows;
    return rows.sort((a, b) => {
      const byName = a.athlete_last_name.localeCompare(b.athlete_last_name) || a.athlete_first_name.localeCompare(b.athlete_first_name);
      if (sort === "position") return (a.primary_position || "ZZ").localeCompare(b.primary_position || "ZZ")
        || (a.secondary_position || "ZZ").localeCompare(b.secondary_position || "ZZ") || byName;
      if (sort === "division") return (parseInt(a.age_group, 10) - parseInt(b.age_group, 10)) || byName;
      if (sort === "jersey") return (b.jersey?.updated_at ?? "").localeCompare(a.jersey?.updated_at ?? "") || byName;
      return byName;
    });
  }, [data, directory, jerseys, search, division, team, position, status, path, submittedOnly, sort, rosterByRegistration, acceptedRosterIds]);
  const jerseyGroups = useMemo(() => {
    const groups = new Map<string, typeof filtered>();
    for (const athlete of filtered) {
      for (const teamName of rosterByRegistration.get(athlete.id) ?? []) {
        const rows = groups.get(teamName) ?? [];
        rows.push(athlete);
        groups.set(teamName, rows);
      }
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  }, [filtered, rosterByRegistration]);
  const accepted = data?.assignments ? new Set(data.assignments.filter(a=>a.roster_status==="ACCEPTED").map(a=>a.tryout_submission_id)).size : null;
  const actions = [
    ["Site operations", "Application status and release information", "/admin/operations"],
    ["Athlete directory", "All registration paths, headshots and linked profiles", "/admin/athletes"],
    ["Check in / walk-up", "Record attendance or register an arriving athlete", "/admin/tryouts/check-in"],
    ["Review & accept", "Review an athlete, make an offer and assign a team", "/admin/tryouts"],
    ["Invite a player", "Guaranteed-play and direct invitations", "/admin/direct-invites"],
    ["Teams & rosters", "Review offers and activate accepted athletes", "/admin/teams"],
    ["Family updates", "Preview unique recipients by team or age group", "/admin/family-updates"],
  ];
  return <main id="main-content" className="min-h-screen bg-black px-4 pb-12 pt-6 text-white md:px-8">
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-5">
        <Link href="/admin" className="text-sm font-black italic">DMV <span className="text-lime-400">ATTACK</span></Link>
        <div className="flex flex-wrap gap-2"><Link className={button} href="/admin/schedule">Schedule</Link>{owner && <Link className={button} href="/admin/payments">Payments</Link>}<Link className={button} href="/admin/settings">Settings</Link></div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 py-7">
        <div><p className="text-[10px] font-black uppercase tracking-[0.22em] text-lime-400">2027 season · {owner ? "Owner" : "Admin"}</p><h1 className="mt-2 text-3xl font-black uppercase tracking-tight sm:text-5xl">{jerseys ? "Jersey submissions" : directory ? "Athlete directory" : "Command Center"}</h1><p className="mt-3 text-sm text-white/60">{jerseys ? "Completed jersey choices and sizes. Refreshes every minute." : directory ? "One directory for tryout, guaranteed-play, walk-up and invited registrations." : `Welcome back, ${name}. Run the season from your existing DMV Attack account.`}</p></div>
        <div className="flex flex-wrap gap-2">{jerseys&&<Link className={button} href="/admin/family-updates?filter=missing_jersey">Email families missing jersey info</Link>}<button className={button} disabled={loading} onClick={()=>{setLoading(true); setError(""); void load();}}>{loading ? "Loading records…" : "Refresh records"}</button></div>
      </div>
      <nav aria-label="Season workspace" className="mb-6 flex gap-2 overflow-x-auto pb-2">{[["Overview","/admin"],["Athletes","/admin/athletes"],["Rosters","/admin/teams"],["Jersey info","/admin/athletes?view=jerseys"],["Attendance","/admin/tryouts/check-in"],["Families","/admin/families"],["Email groups","/admin/family-updates"]].map(([label,href])=><Link key={href} href={href} className={button+" shrink-0"}>{label}</Link>)}</nav>
      {error && <div role="alert" className="mb-5 rounded-xl border border-red-400/40 p-4 text-sm text-red-200">{error} No records are shown until the connection succeeds.</div>}
      {!!data?.problems.length && <div role="alert" className="mb-5 rounded-xl border border-amber-300/40 p-4 text-sm text-amber-100">{data.problems.join(" ")} Unavailable values are shown as —, never zero.</div>}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Registrations",data?.registrations?.length],["Accepted · 2027",accepted],["Athlete profiles",data?.athlete_count],["Families",data?.family_count]].map(([label,value])=><div key={label} className={panel}><p className="text-[10px] font-bold uppercase tracking-widest text-white/60">{label}</p><p className="mt-3 text-3xl font-black">{loading ? "…" : value ?? "—"}</p></div>)}</div>
      {data && <p className="mb-6 text-xs text-white/55">Records read {new Date(data.fetched_at).toLocaleString("en-US",{timeZone:"America/New_York"})} Eastern. Registration totals include every entry path; acceptance is counted from active 2027 rosters.</p>}
      {jerseys && !loading && data?.registrations && data.assignments && <ManualJerseyEntry players={jerseyEntryPlayers} rosters={rosterByRegistration}
        onSaved={(id, jersey) => {
          setData(current => current?.registrations ? {
            ...current,
            registrations: current.registrations.map(row => row.id === id ? { ...row, jersey } : row),
          } : current);
        }} />}
      {!directory && <><section aria-labelledby="quick-actions"><h2 id="quick-actions" className="mb-4 text-xl font-black">Make your next move</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{actions.map(([title,desc,href])=><Link key={href} href={href} className={panel+" min-h-32 transition hover:border-lime-400/60"}><h3 className="font-black text-lime-400">{title} <span aria-hidden>→</span></h3><p className="mt-3 text-xs leading-6 text-white/60">{desc}</p></Link>)}</div></section>
      <section className="mt-8" aria-labelledby="season-teams"><div className="mb-4 flex items-center justify-between"><h2 id="season-teams" className="text-xl font-black">Six teams. One program.</h2><Link className={button} href="/admin/teams">Manage rosters</Link></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{divisions.map(label=>{
        const matches = data?.teams?.filter(t=>t.name.toLowerCase()===label.toLowerCase()) || [];
        const team=matches.length===1?matches[0]:null;
        const rows = team && data?.assignments ? data.assignments.filter(a=>a.team_id===team.id) : null;
        return <article key={label} className={panel+" border-l-2 border-l-lime-400"}><div className="flex justify-between"><h3 className="text-2xl font-black">{label}</h3><span className="text-xs text-white/50">2027</span></div><p className="mt-5 text-sm">Accepted: <strong>{rows ? new Set(rows.filter(a=>a.roster_status==="ACCEPTED").map(a=>a.tryout_submission_id)).size : "—"}</strong> <span className="ml-3 text-white/60">Offers: {rows ? new Set(rows.filter(a=>a.roster_status==="OFFERED").map(a=>a.tryout_submission_id)).size : "—"}</span></p><p className="mt-3 text-xs text-white/60">Coaches: {team?.coaches ? team.coaches.join(", ") || "Unassigned" : "Unavailable"}</p>{!loading && !team && <p className="mt-2 text-xs text-amber-200">{matches.length>1?"Multiple matching teams; review setup.":"Team record not loaded; verify setup."}</p>}<Link href={team ? `/admin/teams?team=${encodeURIComponent(team.id)}` : "/admin/teams"} className={button+" mt-4"}>Open roster</Link></article>;
      })}</div></section></>}
      <section className="mt-8" aria-labelledby="directory"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 id="directory" className="text-xl font-black">Find an athlete</h2><Link className={button} href="/admin/tryouts">Open review tools</Link></div><div className={panel}>
        {jerseys ? <div className="grid gap-3 sm:grid-cols-2"><input className="min-h-12 rounded-xl border border-white/20 bg-black px-4 text-sm" aria-label="Search jersey roster" placeholder="Search athlete name…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Team" className={button+" bg-black"} value={team} onChange={e=>setTeam(e.target.value)}><option value="">All teams</option>{[...new Set(data?.teams?.map(row => row.name))].sort((a,b)=>a.localeCompare(b, undefined, {numeric:true})).map(name=><option key={name}>{name}</option>)}</select></div> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><input className="min-h-12 rounded-xl border border-white/20 bg-black px-4 text-sm" aria-label="Search all athletes" placeholder="Name, registration ID, family, email…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Age group" className={button+" bg-black"} value={division} onChange={e=>setDivision(e.target.value)}><option value="">All divisions</option>{["10U","12U","14U","15U","18U"].map(d=><option key={d}>{d}</option>)}</select><select aria-label="Registration status" className={button+" bg-black"} value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{["REGISTERED","CHECKED_IN","EVALUATING","CALLBACK","OFFERED","ACCEPTED","DECLINED","PASS"].map(s=><option key={s}>{s}</option>)}</select><select aria-label="Entry path" className={button+" bg-black"} value={path} onChange={e=>setPath(e.target.value)}><option value="">All entry paths</option><option value="invited">Direct invitation / guaranteed-play</option><option value="other">Other / entry path not recorded</option></select></div>}
        <p className="mt-4 text-xs text-white/55">Tryout and walk-up records share the same database. Original source labels are shown as recorded; an unknown entry path is never guessed.</p>
        {directory && !jerseys && <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <select aria-label="Team" className={button+" bg-black"} value={team} onChange={e=>setTeam(e.target.value)}>
            <option value="">All teams</option>
            {[...new Set(data?.teams?.map(row => row.name))].sort((a,b)=>a.localeCompare(b, undefined, { numeric:true })).map(name=><option key={name}>{name}</option>)}
          </select>
          <select aria-label="Position" className={button+" bg-black"} value={position} onChange={e=>setPosition(e.target.value)}>
            <option value="">All positions</option>
            {positions.map(name=><option key={name}>{name}</option>)}
          </select>
          <select aria-label="Sort athletes" className={button+" bg-black"} value={sort} onChange={e=>setSort(e.target.value)}>
            <option value="name">Sort by last name</option><option value="division">Sort by division</option>
            <option value="position">Sort by primary position</option><option value="jersey">Sort by latest jersey save</option>
          </select>
        </div>}
        {(directory || jerseys) && <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={submittedOnly} onChange={event => setSubmittedOnly(event.target.checked)} />
          {jerseys ? "Show only rostered players with completed jersey forms" : "Show completed jersey submissions only"}
        </label>}
        {jerseys && !loading && data && <section aria-labelledby="pending-jersey-forms" className="mt-6 space-y-3 rounded-2xl border border-amber-300/25 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 id="pending-jersey-forms" className="font-black text-amber-200">Jersey forms needing roster review</h3>
              <p className="mt-1 text-xs text-white/65">These forms are saved. Check the player match before using their choices for an order. Team filters apply to the roster list below.</p>
            </div>
            <Link href="/admin/family-info-intakes" className={button}>Match family forms</Link>
          </div>
          {data.jersey_intakes == null && <p className="text-sm text-amber-200">Family forms could not be loaded. Refresh to retry.</p>}
          {data.jersey_intakes != null && pendingJerseyForms.length + unrosteredJerseyForms.length === 0 &&
            <p className="text-sm text-white/65">No forms needing review match this search.</p>}
          <ul className="divide-y divide-white/10">
            {pendingJerseyForms.map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
              <div><p className="font-bold">{row.athlete_first_name} {row.athlete_last_name}</p>
                <p className="text-xs text-white/60">{row.age_group} on form · {row.review_status === "needs_follow_up" ? "Follow up" : "Awaiting roster match"} · {new Date(row.created_at).toLocaleString("en-US", { timeZone: "America/New_York" })} Eastern</p></div>
              <p>{row.jersey_choices.map(number => "#" + number).join(" → ")} · {jerseySizes[row.jersey_size] ?? row.jersey_size}</p>
            </li>)}
            {unrosteredJerseyForms.map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
              <div><p className="font-bold">{row.athlete_first_name} {row.athlete_last_name}</p>
                <p className="text-xs text-white/60">Saved choices · No active team assignment</p></div>
              <p>{row.jersey?.choices.map(number => "#" + number).join(" → ")} · {jerseySizes[row.jersey?.jersey_size ?? ""] ?? row.jersey?.jersey_size}</p>
            </li>)}
          </ul>
        </section>}
        {loading ? <p className="py-10 text-center text-sm" role="status">Loading existing athlete records…</p> : !data?.registrations ? <p className="py-10 text-center text-sm text-amber-200">Registration data unavailable. Refresh to retry.</p> : jerseys ? <><p className="my-4 text-xs text-white/60" aria-live="polite">{filtered.length} accepted athletes · updates every minute</p><div className="space-y-5">{jerseyGroups.map(([teamName, athletes])=><section key={teamName} className="overflow-hidden rounded-2xl border border-white/15"><header className="flex items-center justify-between bg-lime-400/10 px-4 py-3"><h3 className="font-black text-lime-300">{teamName}</h3><span className="text-xs text-white/60">{athletes.length} {athletes.length===1?"athlete":"athletes"}</span></header><div className="divide-y divide-white/10">{athletes.map(r=><article key={r.id} className="grid gap-2 px-4 py-4 sm:grid-cols-[1.1fr_1fr_0.8fr_0.7fr] sm:items-center"><div><p className="font-bold">{r.athlete_first_name} {r.athlete_last_name}</p><p className="text-xs text-white/50">{r.age_group} · {r.primary_position || "Position not recorded"}</p></div><div><p className="text-[10px] uppercase tracking-wider text-white/45">Ranked numbers</p><p className="font-semibold">{r.jersey?.choices?.length===3 ? r.jersey.choices.map(n=>"#"+n).join(" → ") : "Pending"}</p></div><div><p className="text-[10px] uppercase tracking-wider text-white/45">Size</p><p className="font-semibold">{r.jersey?.jersey_size ? (r.jersey.jersey_size.startsWith("Y") ? "Youth " : "Adult ") + r.jersey.jersey_size.slice(1) : "Pending"}</p></div><div><p className="text-[10px] uppercase tracking-wider text-white/45">Final number</p><p className="font-semibold">{r.jersey?.final_number != null ? "#"+r.jersey.final_number : "Not assigned"}</p></div></article>)}</div></section>)}</div>{!filtered.length && <p className="py-8 text-center text-sm text-white/60">No accepted athletes match this team or search.</p>}</> : <><p className="my-4 text-xs text-white/60" aria-live="polite">{filtered.length} matching registrations</p><div className="grid gap-3 lg:grid-cols-2">{(directory?filtered:filtered.slice(0,6)).map(r=><article key={r.id} className="overflow-hidden rounded-xl border border-white/15 p-4">
          {!jerseys && <Link href={`/admin/tryouts?registration=${encodeURIComponent(r.id)}`} className={`mb-3 flex items-center justify-center overflow-hidden rounded-xl bg-white/5 ${directory ? "h-16 w-16" : "h-64"}`} aria-label={`View photo and registration for ${r.athlete_first_name} ${r.athlete_last_name}`}>
            {r.headshot_url ? <Image unoptimized width={640} height={640} src={r.headshot_url} alt={`${r.athlete_first_name} ${r.athlete_last_name}`} className={`h-full w-full ${directory ? "object-cover" : "object-contain"}`} /> : <span className="px-4 text-center text-sm text-white/55">{r.has_headshot ? "Photo unavailable — refresh records to retry" : "No photo uploaded"}</span>}
          </Link>}<div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-black">{r.athlete_first_name} {r.athlete_last_name}</h3><p className="mt-1 break-all text-xs text-white/55">{r.tryout_id} · {r.age_group} · {r.primary_position || "Position not recorded"}</p></div><span className="rounded-full bg-lime-400/10 px-3 py-2 text-[10px] font-bold text-lime-300">{r.status}</span></div>{!jerseys && <p className="mt-3 text-xs text-white/60">Source: {r.referral_source || "Not recorded"}<br/>Family: {r.linked_family_id?"Linked":"Not linked"} · Athlete profile: {r.linked_athlete_id?"Linked":"Not linked"}<br/>Headshot: {r.has_headshot?"On file":"Not on file"}</p>}{directory && <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
            <div><dt className="text-white/60">Teams</dt><dd>{rosterByRegistration.get(r.id)?.join(", ") || "No team listed"}</dd></div>
            <div><dt className="text-white/60">School and class year</dt><dd>{[r.school, r.graduation_year].filter(Boolean).join(" · ") || "Not on file"}</dd></div>
            <div><dt className="text-white/60">Secondary position</dt><dd>{r.secondary_position || "Not on file"}</dd></div>
            <div><dt className="text-white/60">Birthdate</dt><dd>{r.date_of_birth || "Not on file"}</dd></div>
            <div><dt className="text-white/60">Registration email</dt><dd className="break-all">{r.parent_email || "Not on file"}</dd></div>
            <div><dt className="text-white/60">Family confirmation</dt><dd>{r.confirmed_at === undefined ? "Unavailable" : r.confirmed_at ? "Confirmed" : "Pending"}</dd></div>
            <div><dt className="text-white/60">Ranked jersey choices</dt><dd>{r.jersey === undefined ? "Unavailable" : r.jersey?.choices.map(number => "#" + number).join(", ") || "Pending"}</dd></div>
            <div><dt className="text-white/60">Jersey size</dt><dd>{r.jersey === undefined ? "Unavailable" : r.jersey?.jersey_size ? (r.jersey.jersey_size.startsWith("Y") ? "Youth " : "Adult ") + r.jersey.jersey_size.slice(1) : "Pending"}</dd></div>
            {r.jersey?.final_number != null && <div><dt className="text-white/60">Final jersey number</dt><dd>#{r.jersey.final_number}</dd></div>}
          </dl>}<Link className={button+" mt-4"} href={`/admin/tryouts?registration=${encodeURIComponent(r.id)}`}>View headshot & registration</Link></article>)}</div>{!filtered.length && <p className="py-8 text-center text-sm text-white/60">No matching registrations. Clear the filters or refresh.</p>}{!directory && filtered.length>6 && <Link href="/admin/athletes" className={button+" mt-5"}>View all {filtered.length} matching records</Link>}</>}
      </div></section>
      <div className="mt-8 grid gap-4 md:grid-cols-2"><section className={panel}><h2 className="font-black">Connected operations</h2><p className="mt-3 text-sm leading-6 text-white/60">Review offers and accept athletes through the current roster workflow. Family profiles and siblings keep their existing links. Team fees and Stripe checkout stay in the current payment system.</p><div className="mt-4 flex flex-wrap gap-2">{owner && <><Link href="/admin/finance" className={button}>Team fee balances</Link><Link href="/admin/foundation" className={button}>Foundation & sponsors</Link></>}<Link href="/admin/family-updates" className={button}>Team email groups</Link></div></section><section className={panel}><h2 className="font-black text-amber-200">Still needs verification</h2><p className="mt-3 text-sm leading-6 text-white/60">Tournament dates are listed in the organization schedule; entry and travel must be confirmed. Practice scheduling, season attendance and a separate coach portal are not enabled by this dashboard. Stripe checkout and email delivery need an end-to-end verification before being called fully tested.</p><Link href="/admin/schedule" className={button+" mt-4"}>Review current schedule</Link></section></div>
      <div className="mt-8 flex justify-end border-t border-white/15 pt-5"><SignOutButton /></div>
    </div>
  </main>;
}
