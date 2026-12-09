import { requireStaff } from "@/lib/admin/auth";
import JerseyOrderBoard from "./JerseyOrderBoard";

export const dynamic = "force-dynamic";

export default async function JerseyOrderPage() {
  await requireStaff();
  return <JerseyOrderBoard />;
}
