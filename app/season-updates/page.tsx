import Link from "next/link";

export const metadata = {
  title: "2027 Season Updates",
  description: "Practice plans, tournament weekends, uniform updates and season payment reminders for DMV Attack families.",
  robots: { index: false, follow: false },
};

// Keep this public bulletin free of individual athlete or family information.
const updated = "December 29, 2026";
const practiceDates = ["January 10", "January 24", "January 31", "February 7", "February 21"];
const tournaments = [
  ["Feb 27–28", "Duel in the DMV", "Upper Marlboro, MD"],
  ["Mar 13–14", "Music City Mayhem", "Murfreesboro, TN"],
  ["Mar 20–21", "Football City Clash", "Rock Hill, SC"],
  ["Apr 3–4", "Virginia Frenzy", "Gainesville, VA"],
  ["Apr 10–11", "PA Classic", "West Bradford Township, PA"],
  ["May 1–2", "National Championship", "Indianapolis, IN"],
];
const payments = [["January 10", "$250"], ["January 24", "$500"], ["February 7", "$750"]];
const section = "rounded-2xl border border-white/15 bg-[#10120f] p-5 sm:p-7";
const heading = "text-2xl font-black uppercase tracking-tight sm:text-3xl";
const action = "inline-flex min-h-12 items-center justify-center rounded-lg px-5 py-3 text-sm font-bold";

export default function SeasonUpdatesPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#080a07] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3 font-black uppercase tracking-tight">
            <span className="h-3 w-3 bg-lime-400" aria-hidden="true" /> DMV Attack
          </Link>
          <Link href="/jersey-submission" className="text-sm font-bold text-lime-300 underline underline-offset-4">Jersey submission</Link>
        </div>
      </header>
      <div className="mx-auto max-w-5xl space-y-6 px-5 pb-16 pt-10 sm:px-8 sm:pt-16">
        <div className="border-b border-white/15 pb-8">
          <p className="text-xs font-bold uppercase tracking-widest text-lime-400">2027 7v7 Season</p>
          <h1 className="mt-3 text-5xl font-black uppercase leading-none tracking-tight sm:text-7xl">Season <span className="text-lime-400">updates.</span></h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75">Bookmark this page for practice plans, tournament information, jersey news and payment reminders throughout the season. Families will continue to receive schedule updates and important announcements by email.</p>
          <p className="mt-4 text-xs text-white/55">Last updated {updated}</p>
          <nav aria-label="Page sections" className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-sm font-bold text-lime-300">
            <a href="#practice">Practices</a><a href="#tournaments">Tournaments</a><a href="#uniforms">Uniforms</a><a href="#payments">Payments</a>
          </nav>
        </div>
        <section aria-labelledby="news-heading" className="rounded-2xl border border-lime-400/35 bg-lime-400/10 p-5 sm:p-7">
          <h2 id="news-heading" className="text-lg font-black uppercase text-lime-300">Latest update</h2>
          <p className="mt-2 text-lg font-bold">Holiday break & preseason planning</p>
          <p className="mt-2 text-sm leading-relaxed text-white/80">Our coaches are finalizing the January and February practice schedule. Uniform orders are planned for this week. Please submit any outstanding jersey choices as soon as possible.</p>
          <p className="mt-3 text-sm text-white/65">Our first scheduled tournament is February 27–28.</p>
        </section>
        <section id="practice" aria-labelledby="practice-heading" className={section}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="practice-heading" className={heading}>Practice schedule</h2>
            <span className="rounded-full border border-amber-300/50 px-3 py-1 text-xs font-bold text-amber-200">Proposed · pending approval</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-white/70">Dates, location and times are pending final coaching and field confirmation. Please wait for the official announcement before making plans.</p>
          <ul className="mt-5 divide-y divide-white/10 border-y border-white/10">
            {practiceDates.map(date => <li key={date} className="flex flex-wrap items-center justify-between gap-2 py-4"><span className="text-base font-bold">Sunday, {date}</span><span className="text-sm text-white/60">Proposed practice</span></li>)}
          </ul>
          <p className="mt-4 text-sm text-white/70">No planned practice on January 17 (MLK weekend) or February 14 (Valentine&apos;s Day weekend).</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-black/30 p-4"><p className="text-sm text-white/65">12U / 13U &amp; 14U</p><p className="mt-1 text-xl font-black">2:00–3:15 PM</p></div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-4"><p className="text-sm text-white/65">All 15U &amp; 18U</p><p className="mt-1 text-xl font-black">3:15–4:30 PM</p></div>
          </div>
          <div className="mt-5"><p className="font-bold">Proposed location: Independence High School</p><a className="mt-1 inline-block text-sm text-lime-300 underline underline-offset-4" href="https://www.google.com/maps/search/?api=1&query=23115+Learning+Circle+Ashburn+VA+20148">23115 Learning Circle, Ashburn, VA 20148</a></div>
          <p className="mt-4 text-sm text-white/65">Times are Eastern. Weather, field availability and school sports commitments may affect practices.</p>
        </section>
        <section id="tournaments" aria-labelledby="tournaments-heading" className={section}>
          <h2 id="tournaments-heading" className={heading}>Tournament calendar</h2>
          <div className="mt-5 divide-y divide-white/10">
            {tournaments.map(([dates, name, city]) => <article key={name} className="grid gap-1 py-4 sm:grid-cols-[120px_1fr] sm:gap-4"><p className="font-bold text-lime-300">{dates}</p><div><h3 className="font-bold">{name}</h3><p className="mt-1 text-sm text-white/65">{city}</p></div></article>)}
          </div>
          <p className="mt-3 text-sm leading-relaxed text-white/65">Dates and cities may change. National Championship participation requires qualification. Game times and team-specific information will follow when confirmed. Family travel and accommodation are not included.</p>
        </section>
        <section id="uniforms" aria-labelledby="uniforms-heading" className={section}>
          <h2 id="uniforms-heading" className={heading}>Uniforms</h2>
          <p className="mt-3 leading-relaxed text-white/75">Jerseys are scheduled to be ordered this week. The season package includes three custom jerseys and two team towels per athlete. If you have not submitted your three jersey number preferences and size, please do so promptly. Final numbers are assigned by coaches.</p>
          <Link href="/jersey-submission" className={action + " mt-5 border border-white/25 hover:border-lime-400"}>Submit jersey choices</Link>
        </section>
        <section id="payments" aria-labelledby="payments-heading" className={section}>
          <h2 id="payments-heading" className={heading}>Season payments</h2>
          <p className="mt-3 text-3xl font-black text-lime-300">$750 <span className="text-sm font-normal text-white/65">per athlete</span></p>
          <p className="mt-3 text-sm leading-relaxed text-white/70">Pay in full, in installments or in custom amounts. The amounts below are cumulative totals, including previous payments.</p>
          <dl className="mt-5 divide-y divide-white/10 border-y border-white/10">{payments.map(([date, amount]) => <div key={date} className="flex justify-between gap-4 py-4"><dt className="font-bold">{date}</dt><dd className="font-black">{amount}</dd></div>)}</dl>
          <Link href="/payments" className={action + " mt-5 bg-lime-400 text-black hover:bg-lime-300"}>Make a payment</Link>
          <p className="mt-3 text-sm text-white/65">No login required for payments. Personal account information is not shown on this page.</p>
        </section>
        <footer className="border-t border-white/15 pt-6 text-sm text-white/70">
          Questions or need to report an absence? <a className="font-bold text-lime-300 underline underline-offset-4" href="mailto:dmvattack@gmail.com">Email the coaching staff.</a>
        </footer>
      </div>
    </main>
  );
}
