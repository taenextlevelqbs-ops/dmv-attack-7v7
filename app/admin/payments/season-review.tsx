"use client";
import { useState, useEffect, useCallback } from "react";
import { formatMoney } from "@/lib/finance/money.mjs";
type Review = {id:string;athlete_name:string;parent_email:string;age_group:string;amount_cents:number};
type Notice = {id:string;audience:string;state:string;payload:{athlete:string;team:string;amount_cents:number}};
type Unallocated = Review & {status:string;paid:boolean;refunded_cents:number};
type Data = {enabled:boolean;reviews:Review[];notifications:Notice[];unallocated?:Unallocated[]};
type AccountOption = {id:string;label:string};
export default function SeasonReview({accounts,onAllocated}:{accounts:AccountOption[];onAllocated:()=>void}) {
  const [data,setData] = useState<Data|null>(null);
  const [error,setError] = useState("");
  const [selected,setSelected] = useState<Record<string,string>>({});
  const [saving,setSaving] = useState(false);
  const load = useCallback(() => fetch("/api/admin/finance/season-review", {cache:"no-store"})
    .then(response=>{ if(!response.ok) throw new Error("Payment review unavailable."); return response.json(); })
    .then((body: Data)=>{ setData(body); setError(""); })
    .catch(()=>setError("Payment review unavailable.")), []);
  useEffect(()=>{void load(); const id=window.setInterval(()=>void load(),30000); return ()=>window.clearInterval(id);},[load]);
  async function resolve(id:string) {
    if (!window.confirm("Mark this request reviewed? This does not credit a payment or send a message.")) return;
    const response=await fetch("/api/admin/finance/season-review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
    if(!response.ok){setError("Unable to resolve request.");return;}
    await load();
  }
  async function allocate(id:string) {
    const account_id=selected[id];
    if(!account_id || saving || !window.confirm("Assign this verified payment to the selected athlete? No additional charge or email will be sent.")) return;
    setSaving(true);
    try {
      const response=await fetch("/api/admin/finance/season-review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,account_id})});
      if(!response.ok) throw new Error((await response.json()).error || "Unable to allocate payment.");
      await load();onAllocated();
    } catch(e){setError(e instanceof Error?e.message:"Unable to allocate payment.");}finally{setSaving(false);}
  }
  if(!data?.enabled && !error) return null;
  return <section className="my-5 rounded-xl border border-white/15 p-5">
    <div className="flex justify-between gap-4"><h2 className="text-xl font-bold">Season payment review</h2><button onClick={()=>void load()} className="text-lime-300 underline">Refresh</button></div>
    {error && <p role="alert" className="text-amber-300">{error}</p>}
    {data?.enabled && <>
      <h3 className="mt-5 font-bold">Confirmed payments awaiting roster match ({data.unallocated?.length ?? 0})</h3>
      <p className="text-xs text-white/60">These funds have been confirmed by Stripe but have not been credited to an athlete. Verify the payer and assign the correct account; never ask the parent to pay again for the same amount.</p>
      {data.unallocated?.map(r=><div key={r.id} className="mt-3 border-t border-white/10 pt-3"><p className="font-bold capitalize">{r.athlete_name} · {r.age_group}</p><p className="text-sm">{r.parent_email} · Received {formatMoney(r.amount_cents)} · Refunded {formatMoney(r.refunded_cents)} · {r.status}</p>
        {["PAID","PARTIALLY_REFUNDED"].includes(r.status)&&<div className="mt-2 flex flex-wrap gap-2"><select aria-label={"Assign account for "+r.athlete_name} className="max-w-full rounded-lg border border-white/20 bg-black p-2 text-sm" value={selected[r.id]||""} onChange={e=>setSelected(v=>({...v,[r.id]:e.target.value}))}><option value="">Select athlete fee account</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select><button disabled={!selected[r.id]||saving} onClick={()=>void allocate(r.id)} className="rounded-lg bg-lime-400 px-3 py-2 text-sm font-bold text-black disabled:opacity-50">Assign payment</button></div>}</div>)}
      <h3 className="mt-5 font-bold">Requests needing review ({data.reviews.length})</h3>
      <p className="text-xs text-white/60">No payment was collected for these requests. Confirm details with the family before creating a payment link.</p>
      {data.reviews.map(r=><div key={r.id} className="mt-3 border-t border-white/10 pt-3"><p className="font-bold capitalize">{r.athlete_name} · {r.age_group}</p><p className="text-sm">{r.parent_email} · Requested {formatMoney(r.amount_cents)}</p><button onClick={()=>void resolve(r.id)} className="mt-2 text-sm text-lime-300 underline">Mark reviewed</button></div>)}
      <h3 className="mt-5 font-bold">Recent automatic payment emails</h3>
      <p className="text-xs text-white/60">Provider acceptance is marked SENT; delivery to inbox is not guaranteed.</p>
      {data.notifications.map(n=><div key={n.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-sm"><span>{n.payload.athlete} · {n.payload.team} · {formatMoney(n.payload.amount_cents)} · {n.audience}</span><strong className={n.state==="SENT"?"text-lime-300":"text-amber-300"}>{n.state}</strong></div>)}
    </>}
  </section>;
}
