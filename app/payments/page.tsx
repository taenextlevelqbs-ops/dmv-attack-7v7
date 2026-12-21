import PaymentForm from "./payment-form";
export const metadata = { title: "2027 Season Payments | DMV Attack", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default function PaymentsPage() {
  // Checkout stays disabled until an isolated test database and Stripe sandbox are configured.
  return <PaymentForm enabled={process.env.DMV_SEASON_PAYMENT_PREVIEW === "true" && process.env.VERCEL_ENV !== "production"} />;
}
