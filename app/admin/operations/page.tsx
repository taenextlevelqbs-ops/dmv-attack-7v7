import Link from "next/link";

export default function OperationsPage() {
  const environment = process.env.VERCEL_ENV ?? "Local";
  const commit = process.env.VERCEL_GIT_COMMIT_SHA;

  return (
    <main id="main-content" className="min-h-screen bg-black px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/admin" className="text-sm font-bold text-lime-400 hover:underline">
          Back to Command Center
        </Link>
        <h1 className="mt-6 text-3xl font-black">Site operations</h1>
        <dl className="mt-6 grid gap-4 rounded-2xl border border-white/20 p-5 sm:grid-cols-3">
          <div><dt className="text-sm text-white/65">Environment</dt><dd className="mt-1 font-bold capitalize">{environment}</dd></div>
          <div><dt className="text-sm text-white/65">Release commit</dt><dd className="mt-1 font-mono">{commit?.slice(0, 12) ?? "Unavailable"}</dd></div>
          <div><dt className="text-sm text-white/65">Application</dt><dd className="mt-1 font-bold">Responding</dd></div>
        </dl>
        <p className="mt-4 text-sm text-white/65">This page confirms the application responded now. Database, email and payment service health are checked separately.</p>
        <ul className="mt-6 flex flex-wrap gap-4 text-sm font-bold text-lime-400">
          <li><Link href="/api/status" className="hover:underline">Public status endpoint</Link></li>
          <li><Link href="/family-access" className="hover:underline">Family access page</Link></li>
        </ul>
      </div>
    </main>
  );
}
