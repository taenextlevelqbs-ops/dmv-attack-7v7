"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Jersey = {
  choices: number[] | null;
  jersey_size: string | null;
  final_number: number | null;
  updated_at: string | null;
};
type Registration = {
  id: string;
  athlete_first_name: string;
  athlete_last_name: string;
  age_group: string | null;
  tryout_id: string | null;
  jersey?: Jersey | null;
};
type Team = { id: string; name: string; age_group: string | null };
type Assignment = { team_id: string; tryout_submission_id: string; roster_status: string };
type Payload = {
  fetched_at: string;
  problems: string[];
  registrations: Registration[] | null;
  teams: Team[] | null;
  assignments: Assignment[] | null;
};

const button = "inline-flex min-h-11 items-center justify-center rounded-xl border border-white/20 px-4 py-2 text-sm font-bold transition hover:border-lime-400 focus-visible:outline-lime-400";
const panel = "rounded-2xl border border-white/15 bg-white/[0.035] p-4 sm:p-5";
const demoIds = new Set([
  "00000000-0000-4000-8000-000000000027",
  "00000000-0000-4000-8000-000000000028",
]);
const sizeOrder = ["YXS", "YS", "YM", "YL", "YXL", "AS", "AM", "AL", "AXL", "A2XL", "A3XL", "A4XL"];

function readableSize(value: string | null | undefined) {
  if (!value) return "Pending";
  return (value.startsWith("Y") ? "Youth " : "Adult ") + value.slice(1);
}
function escapeCsv(value: string | number | null | undefined) {
  const text = value == null ? "" : String(value);
  return '"' + text.replaceAll('"', '""') + '"';
}
function BarChart({ title, items, emptyLabel }: { title: string; items: { label: string; count: number }[]; emptyLabel: string }) {
  const max = Math.max(1, ...items.map(item => item.count));
  return <section className={panel}>
    <h2 className="text-base font-black sm:text-lg">{title}</h2>
    {items.length === 0 ? <p className="mt-4 text-sm text-white/55">{emptyLabel}</p> : <div className="mt-4 space-y-3">
      {items.map(item => <div key={item.label} className="grid grid-cols-[5rem_1fr_2rem] items-center gap-2 text-xs sm:grid-cols-[6rem_1fr_2.5rem]">
        <span className="truncate text-white/75">{item.label}</span>
        <div className="h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label={item.label + ": " + item.count}>
          <div className="h-full rounded-full bg-lime-400" style={{ width: Math.max(item.count ? 5 : 0, item.count / max * 100) + "%" }} />
        </div>
        <strong className="text-right tabular-nums">{item.count}</strong>
      </div>)}
    </div>}
  </section>;
}

export default function JerseyOrderBoard() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [division, setDivision] = useState("");
  const [team, setTeam] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/admin/command-center", { cache: "no-store", signal });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Unable to load jersey records.");
      if (!signal?.aborted) { setData(json); setError(""); }
    } catch (reason) {
      if (signal?.aborted) return;
      setData(null);
      setError(reason instanceof Error ? reason.message : "Unable to load jersey records.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const initialTimer = window.setTimeout(() => { void load(controller.signal); }, 0);
    const timer = window.setInterval(() => { void load(); }, 60_000);
    return () => {
      controller.abort();
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [load]);

  const teams = data?.teams ?? [];
  const teamNames = useMemo(() => new Map(teams.map(row => [row.id, row.name])), [teams]);
  const accepted = useMemo(() => {
    const acceptedIds = new Set((data?.assignments ?? [])
      .filter(row => ["ACCEPTED", "ACTIVE"].includes(row.roster_status) && teamNames.has(row.team_id))
      .map(row => row.tryout_submission_id));
    const submitted = data?.registrations ?? [];
    return submitted
      .filter(row => acceptedIds.has(row.id) && !demoIds.has(row.id) &&
        !/demo|test profile/i.test([row.tryout_id, row.athlete_first_name, row.athlete_last_name].join(" ")))
      .map(row => ({
        ...row,
        team_names: [...new Set((data?.assignments ?? [])
          .filter(entry => entry.tryout_submission_id === row.id &&
            ["ACCEPTED", "ACTIVE"].includes(entry.roster_status))
          .map(entry => teamNames.get(entry.team_id))
          .filter((name): name is string => Boolean(name)))].sort((a, b) => a.localeCompare(b)),
      }))
      .sort((a, b) => a.athlete_last_name.localeCompare(b.athlete_last_name) ||
        a.athlete_first_name.localeCompare(b.athlete_first_name));
  }, [data, teamNames]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return accepted.filter(row =>
      (!division || row.age_group === division) &&
      (!team || row.team_names.includes(team)) &&
      (!term || [row.athlete_first_name, row.athlete_last_name, row.team_names.join(" ")]
        .join(" ").toLowerCase().includes(term)));
  }, [accepted, division, team, search]);

  const completed = filtered.filter(row =>
    row.jersey?.choices?.length === 3 && Boolean(row.jersey?.jersey_size?.trim()));
  const pending = filtered.length - completed.length;
  const sizes = sizeOrder
    .map(code => ({ label: readableSize(code), count: completed.filter(row => row.jersey?.jersey_size === code).length }))
    .filter(item => item.count > 0);
  const firstChoices = new Map<number, number>();
  for (const row of completed) {
    const first = row.jersey?.choices?.[0];
    if (typeof first === "number") firstChoices.set(first, (firstChoices.get(first) ?? 0) + 1);
  }
  const numberItems = [...firstChoices.entries()]
    .map(([number, count]) => ({ label: "#" + number, count }))
    .sort((a, b) => b.count - a.count || Number(a.label.slice(1)) - Number(b.label.slice(1)))
    .slice(0, 10);

  const jerseyUnavailable = Boolean(data?.problems?.some(item => /jersey submissions unavailable/i.test(item)));
  const divisionOptions = [...new Set(accepted.map(row => row.age_group).filter((value): value is string => Boolean(value)))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const teamOptions = [...new Set(accepted.flatMap(row => row.team_names))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  function exportCsv() {
    const rows = [
      ["Athlete", "Division", "Team(s)", "Choice 1", "Choice 2", "Choice 3", "Jersey size", "Last updated"],
      ...filtered.map(row => [
        row.athlete_first_name + " " + row.athlete_last_name,
        row.age_group || "",
        row.team_names.join(" / "),
        row.jersey?.choices?.[0] ?? "",
        row.jersey?.choices?.[1] ?? "",
        row.jersey?.choices?.[2] ?? "",
        readableSize(row.jersey?.jersey_size),
        row.jersey?.updated_at || "",
      ]),
    ];
    const csv = rows.map(row => row.map(escapeCsv).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "dmv-attack-jersey-order.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return <main id="main-content" className="min-h-screen bg-black px-4 pb-12 pt-6 text-white md:px-8">
    <div className="mx-auto max-w-7xl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-5">
        <Link href="/admin" className="text-sm font-black italic">DMV <span className="text-lime-400">ATTACK</span></Link>
        <div className="flex flex-wrap gap-2">
          <Link className={button} href="/admin/athletes">Athlete directory</Link>
          <Link className={button} href="/admin/teams">Rosters</Link>
          <Link className={button} href="/admin/schedule">Schedule</Link>
        </div>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-4 py-7">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-lime-400">2027 season · Coaches</p>
          <h1 className="mt-2 text-3xl font-black uppercase tracking-tight sm:text-5xl">Jersey order board</h1>
          <p className="mt-3 max-w-2xl text-sm text-white/60">Accepted players, their ranked number requests, and jersey sizes. Updates automatically every minute.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={button} disabled={loading} onClick={() => { setLoading(true); void load(); }}>
            {loading ? "Refreshing…" : "Refresh now"}
          </button>
          <button className={button + " border-lime-400/60 text-lime-300"} disabled={filtered.length === 0 || jerseyUnavailable} onClick={exportCsv}>
            Export distributor CSV
          </button>
        </div>
      </div>

      {error && <div role="alert" className="mb-5 rounded-xl border border-red-400/40 p-4 text-sm text-red-200">{error} No records are shown until access is restored.</div>}
      {data?.problems?.length ? <div role="alert" className="mb-5 rounded-xl border border-amber-300/40 p-4 text-sm text-amber-100">{data.problems.join(" ")} Missing data is shown as unavailable, not as zero.</div> : null}

      <section className={panel}>
        <div className="grid gap-3 sm:grid-cols-3">
          <input className="min-h-11 rounded-xl border border-white/20 bg-black px-4 text-sm" aria-label="Search accepted players" placeholder="Search player or team" value={search} onChange={event => setSearch(event.target.value)} />
          <select aria-label="Filter by division" className={button + " bg-black"} value={division} onChange={event => setDivision(event.target.value)}>
            <option value="">All divisions</option>{divisionOptions.map(value => <option key={value}>{value}</option>)}
          </select>
          <select aria-label="Filter by team" className={button + " bg-black"} value={team} onChange={event => setTeam(event.target.value)}>
            <option value="">All teams</option>{teamOptions.map(value => <option key={value}>{value}</option>)}
          </select>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Accepted players", filtered.length], ["Submitted", jerseyUnavailable ? "—" : completed.length], ["Still needed", jerseyUnavailable ? "—" : pending], ["Ready to order", jerseyUnavailable ? "—" : pending === 0 && filtered.length > 0 ? "Yes" : "Not yet"]].map(([label, value]) =>
          <article key={label} className={panel}><p className="text-[10px] font-bold uppercase tracking-widest text-white/60">{label}</p><p className="mt-3 text-2xl font-black sm:text-3xl">{loading ? "…" : value}</p></article>)}
      </div>

      {data && <p className="mt-4 text-xs text-white/50">Last updated {new Date(data.fetched_at).toLocaleString("en-US", { timeZone: "America/New_York" })} Eastern · Accepted roster members only. Family emails and dates of birth are not shown or exported.</p>}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <BarChart title="Jersey sizes" items={jerseyUnavailable ? [] : sizes} emptyLabel={jerseyUnavailable ? "Size data unavailable. Refresh or ask an admin to check the connection." : "No completed jersey submissions in this selection yet."} />
        <BarChart title="First-choice numbers" items={jerseyUnavailable ? [] : numberItems} emptyLabel={jerseyUnavailable ? "Number data unavailable. Refresh or ask an admin to check the connection." : "No completed jersey submissions in this selection yet."} />
      </div>
      <p className="mt-3 text-xs text-white/50">Number graph counts each player’s first-ranked choice. The roster below keeps all three choices in priority order.</p>

      <section className="mt-5" aria-labelledby="jersey-roster">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div><h2 id="jersey-roster" className="text-xl font-black">Accepted player requests</h2><p className="mt-1 text-xs text-white/50">{filtered.length} players in this view</p></div>
          {pending > 0 && !jerseyUnavailable && <p className="text-sm font-bold text-amber-200">{pending} still need to submit</p>}
        </div>
        {loading && !data ? <p role="status" className="py-10 text-center text-sm text-white/60">Loading saved jersey choices…</p> :
          !data?.registrations ? <p className="py-10 text-center text-sm text-amber-200">Jersey roster unavailable. Refresh to retry.</p> :
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map(row => {
              const choices = row.jersey?.choices ?? [];
              const submitted = choices.length === 3 && Boolean(row.jersey?.jersey_size?.trim());
              return <article key={row.id} className={"rounded-xl border p-4 " + (submitted ? "border-white/15" : "border-amber-300/40")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><h3 className="font-black">{row.athlete_first_name} {row.athlete_last_name}</h3><p className="mt-1 text-xs text-white/55">{row.age_group || "Division not listed"} · {row.team_names.join(", ") || "Team not listed"}</p></div>
                  <span className={"shrink-0 rounded-full px-2 py-1 text-[10px] font-bold " + (submitted ? "bg-lime-400/10 text-lime-300" : "bg-amber-300/10 text-amber-200")}>{submitted ? "Submitted" : "Pending"}</span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-white/50">Choice 1</dt><dd className="font-bold">{choices[0] == null ? "—" : "#" + choices[0]}</dd></div>
                  <div><dt className="text-xs text-white/50">Choice 2</dt><dd className="font-bold">{choices[1] == null ? "—" : "#" + choices[1]}</dd></div>
                  <div><dt className="text-xs text-white/50">Choice 3</dt><dd className="font-bold">{choices[2] == null ? "—" : "#" + choices[2]}</dd></div>
                  <div><dt className="text-xs text-white/50">Jersey size</dt><dd className="font-bold">{readableSize(row.jersey?.jersey_size)}</dd></div>
                </dl>
                {row.jersey?.updated_at && <p className="mt-3 text-[11px] text-white/40">Saved {new Date(row.jersey.updated_at).toLocaleString("en-US", { timeZone: "America/New_York" })} Eastern</p>}
              </article>;
            })}
            {!filtered.length && <p className="py-8 text-center text-sm text-white/55">No accepted players match these filters.</p>}
          </div>}
      </section>
      <p className="mt-8 rounded-xl border border-white/10 p-4 text-xs leading-5 text-white/50">The CSV is a current snapshot of the selected accepted players. Review the pending count before sending it to the distributor.</p>
      <div className="mt-6 border-t border-white/15 pt-5"><Link href="/admin" className="text-sm font-bold text-lime-300">← Back to Command Center</Link></div>
    </div>
  </main>;
}
