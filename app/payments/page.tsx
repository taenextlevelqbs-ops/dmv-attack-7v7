import PaymentForm from "./payment-form";
import { redirect } from "next/navigation";
import { seasonPaymentMode } from "@/lib/finance/season-payment.mjs";
export const metadata = { title: "2027 Season Payments | DMV Attack", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  // Keep shared payment URLs free of third-party attribution parameters.
  if (Object.keys(query).some((key) => key.toLowerCase().startsWith("utm_"))) redirect("/payments");
  return <PaymentForm enabled={seasonPaymentMode(process.env) !== "disabled"} />;
}
