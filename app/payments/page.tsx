import PaymentForm from "./payment-form";
import { seasonPaymentMode } from "@/lib/finance/season-payment.mjs";
export const metadata = { title: "2027 Season Payments | DMV Attack", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default function PaymentsPage() {
  return <PaymentForm enabled={seasonPaymentMode(process.env) !== "disabled"} />;
}
