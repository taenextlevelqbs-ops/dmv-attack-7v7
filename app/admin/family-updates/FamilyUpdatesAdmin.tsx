"use client";
import Link from "next/link";
import {useEffect,useMemo,useRef,useState} from "react";
type Recipient={email:string;athletes:string[]};
type Group={age_group:string;recipients:Recipient[]};
type Team={id:string;name:string;age_group:string;season:string};
type History={id:string;age_group:string;team_id:string|null;subject:string;recipient_count:number;sent_count:number;failed_count:number;created_at:string};
const categories=["ALL","10U","12U","14U","15U","18U"];
export default function FamilyUpdatesAdmin({initialMissingJerseyOnly=false}:{initialMissingJerseyOnly?:boolean}){
 const [groups,setGroups]=useState<Group[]>([]),[teams,setTeams]=useState<Team[]>([]),[history,setHistory]=useState<History[]>([]);
 const [group,setGroup]=useState(initialMissingJerseyOnly?"12U":"ALL"),[team,setTeam]=useState("");
 const [missingJerseyOnly,setMissingJerseyOnly]=useState(initialMissingJerseyOnly);
 const [recipients,setRecipients]=useState<Recipient[]>([]),[digest,setDigest]=useState("");
 const [subject,setSubject]=useState(initialMissingJerseyOnly?"Reminder: DMV Attack jersey choices and size":""),[message,setMessage]=useState(initialMissingJerseyOnly?"Hi DMV Attack families,\n\nIf you have not already done so, please sign in to the Family Portal and submit your athlete’s three ranked jersey number choices and jersey size: https://www.dmvattack.com/family-access\n\nIf you have already submitted everything, thank you—no further action is needed. If you have trouble signing in or saving the form, reply to this email with your athlete’s name and we’ll help.\n\nThank you,\nDMV Attack Coaching Staff":"");
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[result,setResult]=useState("");
 const [previewLoading,setPreviewLoading]=useState(false);
 const previewSequence=useRef(0);
 const chosen=useMemo(()=>groups.find(g=>g.age_group===group),[groups,group]);
 async function loadGroups(){
  const res=await fetch("/api/admin/family-updates",{cache:"no-store"});
  const json=await res.json();if(!res.ok)throw new Error(json.error||"Unable to load family updates");
  setGroups(json.groups??[]);setTeams(json.teams??[]);setHistory(json.history??[]);
 }
 async function loadPreview(ageGroup:string,teamId:string,missingOnly=missingJerseyOnly){
  const sequence=++previewSequence.current;
  setPreviewLoading(true);setDigest("");setRecipients([]);setResult("");
  try{
   const url="/api/admin/family-updates?age_group="+encodeURIComponent(ageGroup)+(teamId?"&team_id="+encodeURIComponent(teamId):"")+(missingOnly?"&submission_filter=missing_jersey":"");
   const res=await fetch(url,{cache:"no-store"});const json=await res.json();
   if(!res.ok)throw new Error(json.error||"Unable to preview recipients");
   if(sequence===previewSequence.current){setRecipients(json.recipients??[]);setDigest(json.digest??"");setError("");}
  }catch(e){if(sequence===previewSequence.current)setError(e instanceof Error?e.message:"Unable to preview recipients");}
  finally{if(sequence===previewSequence.current)setPreviewLoading(false);}
 }
 useEffect(()=>{
  let mounted=true;
  Promise.all([fetch("/api/admin/family-updates",{cache:"no-store"}),fetch("/api/admin/family-updates?age_group="+(initialMissingJerseyOnly?"12U&submission_filter=missing_jersey":"ALL"),{cache:"no-store"})])
   .then(async([a,b])=>{
    const first=await a.json(),second=await b.json();
    if(!a.ok || !b.ok)throw new Error(first.error||second.error||"Unable to load");
    if(mounted){setGroups(first.groups??[]);setTeams(first.teams??[]);setHistory(first.history??[]);
      setRecipients(second.recipients??[]);setDigest(second.digest??"");}
   }).catch(e=>{if(mounted)setError(e instanceof Error?e.message:"Unable to load");})
   .finally(()=>{if(mounted)setLoading(false)});
  return()=>{mounted=false};
 },[initialMissingJerseyOnly]);
 async function send(){
  if(group==="ALL"||busy||previewLoading||!digest||!recipients.length)return;
  const destination=team?teams.find(t=>t.id===team)?.name||group:group;
  if(!window.confirm(`Send this update to ${recipients.length} unique parent email address(es) for ${destination}? This emails real families.`))return;
  setBusy(true);setError("");setResult("");
  try{
   const res=await fetch("/api/admin/family-updates",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({age_group:group,team_id:team||null,submission_filter:missingJerseyOnly?"missing_jersey":"all",subject,message,recipient_digest:digest})});
   const json=await res.json();if(!res.ok)throw new Error(json.error||"Unable to send update");
   setResult(`Sent to ${json.sent} of ${json.recipient_count} families. ${json.failed} failed. Review the history below.`);
   if(json.failed===0){setSubject("");setMessage("");}
   await loadGroups();
   await loadPreview(group,team,missingJerseyOnly);
  }catch(e){setError(e instanceof Error?e.message:"Unable to send. Review send history before trying again.");}
  finally{setBusy(false);}
 }
 return <main className="min-h-screen bg-black px-4 py-10 text-white md:px-8"><div className="mx-auto max-w-6xl">
  <Link href="/admin/tryouts" className="text-xs font-black uppercase tracking-widest text-lime-400">Back to Tryout Command Center</Link>
  <p className="mt-8 text-xs font-black uppercase tracking-[0.2em] text-lime-400">DMV Attack Admin</p>
  <h1 className="mt-3 text-4xl font-black uppercase md:text-5xl">Family Updates</h1>
  <p className="mt-4 max-w-3xl text-sm leading-7 text-white/65">Review the complete season announcement list, or send a private operational update to an individual division or roster. Families with multiple athletes are deduplicated by email.</p>
  {loading?<p className="mt-10">Loading family lists...</p>:<div className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">{categories.map(g=>{
   const count=groups.find(x=>x.age_group===g)?.recipients.length??0;
   return <button key={g} type="button" onClick={()=>{setGroup(g);setTeam("");setResult("");void loadPreview(g,"");}}
     className={`rounded-2xl border p-5 text-left ${group===g?"border-lime-400 bg-lime-400/10":"border-white/15 bg-white/[0.03]"}`}>
     <span className="block text-xl font-black">{g==="ALL"?"All teams":g}</span><span className="mt-2 block text-xs text-white/60">{count} parent emails</span>
   </button>})}</div>}
  <section className="mt-8 rounded-3xl border border-white/15 p-5 md:p-8">
   <div className="grid gap-4 sm:grid-cols-2">
    <div><label htmlFor="division" className="text-xs font-bold uppercase">Age Group</label><select id="division" disabled={loading} value={group} onChange={e=>{const v=e.target.value;setGroup(v);setTeam("");void loadPreview(v,"");}} className="mt-2 w-full rounded-xl border border-white/20 bg-black px-4 py-3">{categories.map(x=><option key={x} value={x}>{x==="ALL"?"All teams":x}</option>)}</select></div>
    <div><label htmlFor="team" className="text-xs font-bold uppercase">Team (Optional)</label><select id="team" disabled={loading||group==="ALL"} value={team} onChange={e=>{setTeam(e.target.value);void loadPreview(group,e.target.value);}} className="mt-2 w-full rounded-xl border border-white/20 bg-black px-4 py-3"><option value="">{group==="ALL"?"All accepted teams":`All accepted ${group} families`}</option>{teams.filter(x=>x.age_group===group).map(x=><option key={x.id} value={x.id}>{x.name} · {x.season}</option>)}</select></div>
   </div>
   <div className="mt-5 flex flex-wrap gap-2" aria-label="Filter families by jersey submission">
    <button type="button" disabled={loading} onClick={()=>{setMissingJerseyOnly(false);void loadPreview(group,team,false);}} aria-pressed={!missingJerseyOnly} className={`rounded-full border px-4 py-2 text-xs font-bold ${!missingJerseyOnly?"border-lime-400 bg-lime-400 text-black":"border-white/20 text-white"}`}>All accepted families</button>
    <button type="button" onClick={()=>{setMissingJerseyOnly(true);void loadPreview(group,team,true);}} aria-pressed={missingJerseyOnly} className={`rounded-full border px-4 py-2 text-xs font-bold ${missingJerseyOnly?"border-lime-400 bg-lime-400 text-black":"border-white/20 text-white"}`}>Missing jersey choices or size</button>
   </div>
   <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
    <h2 className="text-xl font-black uppercase">Family Email List</h2>
    <span className="text-sm font-bold text-lime-400">{previewLoading?"Refreshing...":`${recipients.length} unique parent addresses`}</span>
   </div>
   <p className="mt-2 text-xs text-white/50">{missingJerseyOnly?"Shows only accepted athletes who have not saved all three jersey number choices and a size; a parent with multiple athletes receives one email listing only the athletes still missing information.":"Shows eligible accepted athletes, including staff-added records with incomplete forms, for essential roster operations only. Marketing consent is unchanged. Individual team lists require an accepted team assignment."}</p>
   <div className="mt-4 max-h-60 overflow-y-auto rounded-xl border border-white/10">
    {recipients.map(r=><div key={r.email} className="flex flex-wrap justify-between gap-2 border-b border-white/10 px-4 py-3 text-sm"><span className="break-all text-white/80">{r.email}</span><span className="text-white/50">{r.athletes.join(", ")}</span></div>)}
    {!recipients.length&&<p className="p-5 text-sm text-white/50">No families in this group yet.</p>}
   </div>
  </section>
  {group==="ALL"?<section className="mt-8 rounded-3xl border border-lime-400/25 p-5 md:p-8">
  <h2 className="text-xl font-black uppercase">Season announcement list</h2>
  <p className="mt-2 text-sm text-white/60">All teams combined, with duplicate email addresses removed. Use for essential season announcements only. Copying this list never sends an email.</p>
  <button type="button" disabled={loading||previewLoading||!digest||!recipients.length} onClick={async()=>{try{await navigator.clipboard.writeText(recipients.map(r=>r.email).join(", "));setResult(`Copied ${recipients.length} unique parent addresses.`);setError("");}catch{setError("Unable to copy. Select the addresses from the list above.");}}} className="mt-5 rounded-full bg-lime-400 px-6 py-3 text-sm font-black text-black disabled:opacity-40">Copy {recipients.length} parent addresses</button>
  {error&&<p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}{result&&<p role="status" className="mt-4 text-sm text-lime-300">{result}</p>}
 </section>:<section className="mt-8 rounded-3xl border border-lime-400/25 p-5 md:p-8">
   <h2 className="text-xl font-black uppercase">Send An Update</h2>
   <p className="mt-2 text-sm text-white/60">Practice information, schedules, uniforms, travel details, reminders, or other operational team updates. Emails are sent separately to protect family addresses.{missingJerseyOnly?" This send is limited to families missing jersey choices or size.":""}</p>
   <label htmlFor="subject" className="mt-6 block text-xs font-bold uppercase">Email Subject</label>
   <input id="subject" value={subject} maxLength={150} onChange={e=>setSubject(e.target.value)} placeholder="Example: DMV Attack 12U Practice Schedule" className="mt-2 w-full rounded-xl border border-white/20 bg-black px-4 py-3"/>
   <label htmlFor="message" className="mt-5 block text-xs font-bold uppercase">Message</label>
   <textarea id="message" value={message} maxLength={5000} onChange={e=>setMessage(e.target.value)} rows={7} placeholder="Write your message to the families..." className="mt-2 w-full rounded-xl border border-white/20 bg-black px-4 py-3"/>
   <div className="mt-5 rounded-xl bg-white/[0.04] p-4 text-sm text-white/65"><strong className="text-white">Preview:</strong> DMV Attack {group}: {subject||"(Subject)"}<div className="mt-3 whitespace-pre-wrap">{message||"(Your message)"}</div></div>
   {error&&<p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
   {result&&<p role="status" className="mt-4 text-sm text-lime-300">{result}</p>}
   <button type="button" onClick={send} disabled={busy||previewLoading||!digest||!chosen||!recipients.length||subject.trim().length<4||message.trim().length<10} className="mt-6 rounded-full bg-lime-400 px-8 py-4 text-sm font-black uppercase text-black disabled:opacity-40">{busy?"Sending Updates...":`Review & Send to ${recipients.length} Families`}</button>
   <p className="mt-3 text-xs text-white/50">No emails are sent until you press the button and confirm the recipient count. Do not use for promotional marketing.</p>
  </section>}
  <section className="mt-10"><h2 className="text-xl font-black uppercase">Recent Messages</h2><div className="mt-4 space-y-2">{history.map(h=><div key={h.id} className="rounded-xl border border-white/10 p-4 text-sm"><p className="font-bold">{h.subject} · {h.age_group}</p><p className="mt-1 text-white/50">{new Date(h.created_at).toLocaleString()} · {h.sent_count}/{h.recipient_count} sent{h.failed_count?` · ${h.failed_count} failed`:""}</p></div>)}{!history.length&&<p className="text-sm text-white/50">No messages sent yet.</p>}</div></section>
 </div></main>;
}
