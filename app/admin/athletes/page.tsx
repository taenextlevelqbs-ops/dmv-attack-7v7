import { requireStaff } from "@/lib/admin/auth";
import SeasonWorkspace from "../SeasonWorkspace";
export const dynamic = "force-dynamic";
export default async function AthletesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { profile } = await requireStaff();
  const { view } = await searchParams;
  return <SeasonWorkspace name={profile.first_name || "Coach"} owner={profile.role === "OWNER"} directory jerseys={view === "jerseys"} />;
}
