import Link from "next/link";
import FamilyInfoIntake from "../family-access/FamilyInfoIntake";

export const metadata = {
  title: "Jersey Submission",
  description: "Submit your DMV Attack athlete's 2027 jersey number preferences and size without signing in.",
  robots: { index: false, follow: false },
};

export default function JerseySubmissionPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#080a07] px-5 pb-16 pt-8 text-white sm:pt-12">
      <div className="mx-auto max-w-xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-5">
          <Link href="/" className="font-black uppercase tracking-tight">DMV <span className="text-lime-400">Attack</span></Link>
          <Link href="/season-updates" className="text-sm font-bold text-lime-300 underline underline-offset-4">Season updates</Link>
        </header>
        <p className="mt-8 text-xs font-bold uppercase tracking-widest text-lime-400">2027 uniforms</p>
        <h1 className="mt-2 text-4xl font-black uppercase leading-tight sm:text-5xl">Jersey submission</h1>
        <p className="mt-3 text-sm leading-relaxed text-white/75">No account or login required. Use the email associated with your athlete&apos;s registration. If you already submitted your preferences and size, you do not need to submit again.</p>
        <FamilyInfoIntake showSeasonDetails={false} />
        <p className="mt-6 text-sm text-white/65">Need help? Email <a className="text-lime-300 underline underline-offset-4" href="mailto:dmvattack@gmail.com">dmvattack@gmail.com</a>.</p>
      </div>
    </main>
  );
}
