import Link from "next/link";
import {revalidatePath} from "next/cache";
import {requireOwner} from "@/lib/admin/auth";
import {stripeDatabase} from "@/lib/finance/stripe";

export const dynamic = "force-dynamic";

async function setSponsorApproval(formData: FormData) {
 "use server";
 await requireOwner();
 const id = String(formData.get("id")||"");
 const approved = formData.get("approved")==="true";
 if(!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Invalid sponsor");
 const db = stripeDatabase();
 const {data: order,error:lookupError} = await db.from("foundation_contributions").select("id,kind,status,logo_path,business_name,donor_details").eq("id",id).single();
 if(lookupError || !order || !order.business_name) throw new Error("Sponsor not found");
 if(approved && order.donor_details?.recognitionConsent !== true) throw new Error("Contributor permission is required before publication");
 if(approved && (order.status!=="PAID" || !order.logo_path)) throw new Error("Paid sponsor with logo required for publication");
 const {error} = await db.from("foundation_contributions").update({
   sponsor_approved:approved,logo_approved:approved,published:approved,updated_at:new Date().toISOString()
 }).eq("id",id);
 if(error) throw new Error("Could not update sponsor approval");
 revalidatePath("/admin/foundation");revalidatePath("/foundation");
}

export default async function FoundationAdminPage() {
 await requireOwner();
 const db = stripeDatabase();
 const {data, error} = await db.from("foundation_contributions")
   .select("id,kind,tier,business_name,contact_name,email,website,amount_cents,status,logo_path,published,created_at,donor_details,stripe_session_id")
   .order("created_at",{ascending:false}).limit(100);
 const orders = await Promise.all((data || []).map(async (item) => {
  if (!item.logo_path) return {...item,logo_url:null};
  const {data:signed} = await db.storage.from("foundation-logos").createSignedUrl(item.logo_path, 3600);
  return {...item, logo_url:signed?.signedUrl || null};
 }));
 const goalCents = 750000;
 const seasonStart = "2026-08-01T04:00:00Z";
 const seasonEnd = "2027-08-01T04:00:00Z";
 let raised = 0;
 let totalsAvailable = true;
 for (let offset = 0; ; offset += 500) {
  const page = await db.from("foundation_contributions")
   .select("amount_cents,refunded_cents").in("status",["PAID","PARTIALLY_REFUNDED","REFUNDED"])
   .gte("created_at",seasonStart).lt("created_at",seasonEnd)
   .order("id").range(offset,offset+499);
  if (page.error) { totalsAvailable = false; break; }
  for (const contribution of page.data) raised += Math.max(0,contribution.amount_cents-(contribution.refunded_cents || 0));
  if (page.data.length < 500) break;
 }
 const money = (cents:number) => (cents/100).toLocaleString("en-US",{style:"currency",currency:"USD"});
 return <main className="min-h-screen bg-black px-4 py-10 text-white md:px-8">
  <div className="mx-auto max-w-6xl">
   <Link href="/admin" className="text-xs font-black uppercase tracking-widest text-lime-400">Back To Command Center</Link>
   <h1 className="mt-5 text-3xl font-black uppercase md:text-5xl">Foundation & Sponsors</h1>
   <p className="mt-3 max-w-2xl text-sm leading-7 text-white/60">Private owner-only contributor details, payment records and logo approvals. Stripe webhook updates payment status. Approve uploaded logos only after reviewing the business and artwork.</p>
   <h2 className="mt-7 text-xl font-bold">2027 fundraising goal</h2>
   <p className="my-2 text-sm text-white/65">August 2026 through July 2027. Donations and sponsorships after recorded refunds, before processing fees.</p>
   <div className="grid gap-4 sm:grid-cols-3">
    {Object.entries({Goal:money(goalCents),Raised:totalsAvailable?money(raised):"Unavailable",Remaining:totalsAvailable?money(Math.max(0,goalCents-raised)):"Unavailable"}).map(([label,value])=><div key={label} className="rounded-2xl border border-white/10 p-6"><p>{label}</p><strong className="text-3xl">{value}</strong></div>)}
   </div>
   <Link href="/admin/payments" className="mt-5 inline-block font-bold text-lime-400">View player fees and balances</Link>
   {error && <p role="alert" className="mt-8 text-red-300">Unable to load foundation records. Confirm the database migration and service configuration.</p>}
   <div className="mt-8 space-y-4">
    {orders.map(order=><article key={order.id} className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 md:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
         <h2 className="text-lg font-black uppercase">{order.business_name||"Community contribution"}</h2>
         <p className="mt-1 text-sm text-white/65">{order.contact_name} · <a className="underline underline-offset-4" href={`mailto:${order.email}`}>{order.email}</a></p>
         {order.website && <a href={order.website} rel="noopener noreferrer" target="_blank" className="mt-1 inline-flex text-xs text-lime-400 underline">Business website</a>}
        </div>
        <div className="text-right"><p className="text-xl font-black">{(order.amount_cents/100).toLocaleString("en-US",{style:"currency",currency:"USD"})}</p><p className="mt-1 text-xs font-bold uppercase tracking-wider text-lime-400">{order.status}</p></div>
      </div>
      <div className="mt-4 flex flex-wrap gap-3 text-xs text-white/50"><span>{order.kind==="SPONSORSHIP"?order.tier:"Donation"}</span><span>{new Date(order.created_at).toLocaleDateString("en-US")}</span><span>Published: {order.published?"Yes":"No"}</span></div>
      <div className="mt-4 space-y-2 text-sm text-white/65">
        <p>Phone: {order.donor_details?.phone || "Not provided"}</p>
        <p className="whitespace-pre-line">Mailing address: {order.donor_details?.mailingAddress || "Not provided"}</p>
        <p>Permission for public recognition: {order.donor_details?.recognitionConsent === true ? "Granted" : "Not granted / not recorded"}</p>
        {order.status === "PAID" && order.stripe_session_id && <Link href={`/foundation/thank-you?session_id=${encodeURIComponent(order.stripe_session_id)}`} className="inline-flex text-lime-400 underline">Open verified payment acknowledgment / invoice</Link>}
      </div>
      {order.business_name && <>
        {order.logo_url ? <a className="mt-4 inline-flex text-sm text-lime-400 underline" target="_blank" rel="noopener noreferrer" href={order.logo_url || "#"}>Review uploaded logo</a> : <p className="mt-4 text-xs text-white/50">No logo uploaded. Request a PNG, JPEG or WebP file before approval.</p>}
        {order.status==="PAID" && <form action={setSponsorApproval} className="mt-5">
          <input type="hidden" name="id" value={order.id}/>
          <input type="hidden" name="approved" value={order.published?"false":"true"}/>
          <button type="submit" disabled={!order.published && (!order.logo_path || order.donor_details?.recognitionConsent !== true)} className="rounded-full bg-lime-400 px-6 py-3 text-xs font-black uppercase tracking-wider text-black disabled:cursor-not-allowed disabled:opacity-40">{order.published?"Unpublish Sponsor":"Approve & Publish Sponsor"}</button>
        </form>}
      </>}
    </article>)}
    {!orders.length && !error && <div className="rounded-2xl border border-white/10 p-10 text-center text-white/60">No Foundation contributions have been recorded yet.</div>}
   </div>
   <p className="mt-8 text-xs leading-6 text-white/45">Financial totals are for the most recent 100 records only, do not deduct refunds or fees, and are not accounting statements.</p>
  </div>
 </main>;
}
