import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { createClient as serviceClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import FamilyInfoIntake from "./FamilyInfoIntake";

export const dynamic = "force-dynamic";
const testEmail = "takwancrewsnaylor@yahoo.com";
const sizes = ["YXS","YS","YM","YL","YXL","AS","AM","AL","AXL","A2XL","A3XL","A4XL"];
const sampleId = "00000000-0000-4000-8000-000000000027";
const samplePlayer = { id: sampleId, name: "Coach Tae (test player)", dob: null, email: "", teams: ["18U Green · Test profile"] };
const danteEmail = "danteabsher3@gmail.com";
const dantePlayer = { ...samplePlayer, id: "00000000-0000-4000-8000-000000000028", name: "Coach Dante (test player)" };
const danteCookie = "dmv_dante_demo";
const danteExpires = 1796923075036;

function danteLinkValid(token: string) {
  return Date.now() < danteExpires && /^[a-f0-9]{64}$/.test(token) &&
    createHash("sha256").update(token).digest("hex") === "d5fd179e5c5b91f5a8114bc70098d858cbd8921dc651551f35dd001b671601aa";
}

async function openDanteProfile() {
  const signature = signedDemo("dante:" + danteExpires);
  if (!signature) redirect("/family-access?notice=unavailable");
  (await cookies()).set(danteCookie, signature, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/family-access", expires: new Date(danteExpires),
  });
  redirect("/family-access");
}

async function startDanteDemo(form: FormData) {
  "use server";
  const invite = String(form.get("invite") || "");
  if (!danteLinkValid(invite)) redirect("/family-access?notice=expired");
  const { data } = await db().auth.admin.getUserById("34a18803-04e6-4c0d-a0c5-ca217a4d574c");
  const email = String(form.get("email") || "").trim().toLowerCase();
  const birthday = String(form.get("dob") || "");
  const password = String(form.get("newPassword") || "");
  const retry = "/family-access?invite=" + invite + "&notice=dante_password";
  if (data.user?.email !== danteEmail || email !== danteEmail ||
      !birthday || birthday !== data.user.app_metadata?.family_jersey_demo_dob ||
      password.length < 12 || password.length > 128 || password !== form.get("confirmPassword")) {
    redirect(retry);
  }
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  const { error } = await db().auth.admin.updateUserById(data.user.id, {
    app_metadata: { family_jersey_demo_password: salt + ":" + hash },
  });
  if (error) redirect(retry);
  await openDanteProfile();
}

const demoCookie = "dmv_family_demo";

function signedDemo(date: string) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return date + "." + createHmac("sha256", secret).update("dmv-family-demo:" + date).digest("hex");
}

const tournaments = [
  { dates: "Feb 27–28", name: "Duel in the DMV", location: "Upper Marlboro, MD", start: "2027-02-27", end: "2027-03-01", ends: "2027-03-01T00:00:00-05:00" },
  { dates: "Mar 13–14", name: "Music City Mayhem", location: "Murfreesboro, TN", start: "2027-03-13", end: "2027-03-15", ends: "2027-03-15T00:00:00-04:00" },
  { dates: "Mar 20–21", name: "Football City Clash", location: "Rock Hill, SC", start: "2027-03-20", end: "2027-03-22", ends: "2027-03-22T00:00:00-04:00" },
  { dates: "Apr 3–4", name: "Virginia Frenzy", location: "Gainesville, VA", start: "2027-04-03", end: "2027-04-05", ends: "2027-04-05T00:00:00-04:00" },
  { dates: "Apr 10–11", name: "PA Classic", location: "West Bradford Township, PA", start: "2027-04-10", end: "2027-04-12", ends: "2027-04-12T00:00:00-04:00" },
  { dates: "May 1–2", name: "National Championship", location: "Indianapolis, IN", start: "2027-05-01", end: "2027-05-03", ends: "2027-05-03T00:00:00-04:00" },
];

function calendarLink(title: string, start: string, end: string, location: string, details: string) {
  const params = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${start.replaceAll("-", "")}/${end.replaceAll("-", "")}`, location, details });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function coachMessage(subject: string, athlete: string) {
  const params = new URLSearchParams({
    subject: `DMV Attack · ${subject}`,
    body: `Athlete: ${athlete}\nTopic: ${subject}\n\nMessage:`,
  });
  return `mailto:dmvattack@gmail.com?${params.toString()}`;
}

function FamilySchedule({ teams, athlete, now, id }: { teams: string[]; athlete: string; now: number; id: string }) {
  const practiceGroups = [...new Set(teams.flatMap(name => {
    if (/^(12U|13U|14U)\b/i.test(name)) return ["12U / 13U / 14U · 2:00–3:00 p.m."];
    if (/^(15U|18U)\b/i.test(name)) return ["15U / 18U · 3:00–4:15 p.m."];
    return [];
  }))];
  const showPractice = practiceGroups.length > 0;
  const showDatedPractice = now < Date.parse("2026-12-21T00:00:00-05:00");
  const upcoming = tournaments.filter(event => now < Date.parse(event.ends));
  return <div id={"schedule-"+id} className="scroll-mt-6 space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[10px] font-black uppercase tracking-[0.2em] text-lime-300">Your schedule</p><h3 className="mt-1 text-xl font-black uppercase">Practices + tournaments</h3></div>
      <a className="text-xs font-bold text-lime-300 underline underline-offset-4" href={coachMessage("schedule or attendance", athlete)}>Ask a coach</a>
    </div>
    {showPractice && <article className="rounded-2xl border border-lime-300/30 bg-lime-300/[0.07] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><span className="rounded-full bg-lime-300 px-2.5 py-1 text-[10px] font-black uppercase text-black">Next practice</span>
          <h4 className="mt-3 text-lg font-black">{showDatedPractice ? "Sunday, December 20" : "Sunday practice window"}</h4>
          <p className="mt-1 text-sm text-white/70">{practiceGroups.join(" · ")}</p>
          {!showDatedPractice && <p className="mt-2 text-xs text-white/50">The next practice date will be confirmed by coaches. Practice dates may shift around tournament weekends or weather.</p>}
          <p className="mt-2 text-sm text-white/60">Weather permitting · Independence High School</p>
          <a className="mt-2 inline-block text-sm text-lime-200 underline underline-offset-4" href="https://www.google.com/maps/search/?api=1&amp;query=23115+Learning+Circle+Ashburn+VA+20148">23115 Learning Circle, Ashburn, VA 20148</a>
        </div>
        <div className="flex flex-wrap gap-2">
          {showDatedPractice && <a className={button} href={calendarLink("DMV Attack Practice", "2026-12-20", "2026-12-21", "Independence High School, 23115 Learning Circle, Ashburn, VA 20148", `Weather permitting. ${practiceGroups.join(" · ")}`)}>Add to calendar</a>}
          <a className={button} href={coachMessage("practice attendance", athlete)}>Contact coach</a>
        </div>
      </div>
    </article>}
    <div className="overflow-hidden rounded-2xl border border-white/15">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-4 py-3"><div><p className="text-[10px] font-black uppercase tracking-[0.16em] text-lime-300">2027 season</p><h4 className="font-black">Tournament calendar</h4></div><span className="text-xs text-white/45">{upcoming.length} upcoming</span></div>
      {upcoming.length ? <div className="divide-y divide-white/10">{upcoming.map(event => <article key={event.name} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div className="min-w-[190px]"><p className="text-[10px] font-black uppercase tracking-[0.14em] text-lime-300">{event.dates}</p><h5 className="mt-1 font-bold">{event.name}</h5><p className="mt-1 text-sm text-white/55">{event.location}</p></div>
        <div className="flex flex-wrap gap-2"><a className="rounded-lg border border-white/20 px-3 py-2 text-xs font-bold hover:border-lime-300" href={calendarLink(event.name, event.start, event.end, event.location, "DMV Attack 7v7 tournament. Game times and travel details will be shared when confirmed.")}>Add to calendar</a><a className="rounded-lg border border-white/20 px-3 py-2 text-xs font-bold hover:border-lime-300" href={coachMessage(`${event.name} attendance`, athlete)}>Ask about this event</a></div>
      </article>)}</div> : <p className="p-4 text-sm text-white/55">No upcoming tournament dates are posted right now.</p>}
      <p className="border-t border-white/10 px-4 py-3 text-xs leading-5 text-white/45">Tournament weekend dates and cities are posted. Game times and any travel requirements will be shared by coaches when confirmed.</p>
    </div>
  </div>;
}
const field = "rounded-lg border border-white/30 bg-black px-3 py-2";
const button = "rounded-lg bg-lime-400 px-4 py-2 font-bold text-black";

function db() {
  return serviceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function players(email?: string) {
  const admin = db();
  const { data: assignments, error } = await admin.from("roster_assignments")
    .select("tryout_submission_id,teams!inner(name,season)")
    .eq("teams.season", "2027").in("roster_status", ["ACCEPTED", "ACTIVE"]);
  if (error) throw new Error("Unable to load the roster.");
  const ids = [...new Set(assignments.map((row) => row.tryout_submission_id))];
  if (!ids.length) return [];
  const { data, error: lookupError } = await admin.from("tryout_submissions")
    .select("id,athlete_first_name,athlete_last_name,parent_email,date_of_birth").in("id", ids);
  if (lookupError) throw new Error("Unable to load player records.");
  return data.filter((row) => !email || row.parent_email?.trim().toLowerCase() === email)
    .map((row) => ({
      id: row.id,
      dob: row.date_of_birth,
      email: row.parent_email?.trim().toLowerCase() || "",
      name: [row.athlete_first_name, row.athlete_last_name].join(" "),
      teams: assignments.filter((entry) => entry.tryout_submission_id === row.id).flatMap((entry) =>
        (Array.isArray(entry.teams) ? entry.teams : [entry.teams]).map((team) => team.name)),
    })).sort((a, b) => a.name.localeCompare(b.name));
}

async function requestLink(email: string, dob: string): Promise<"sent" | "not_found" | "rate_limited" | "unavailable"> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.DMV_ATTACK_EMAIL_FROM || "DMV Attack 7v7 <notifications@dmvattack.com>";
  if (!key || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "unavailable";
  try {
    const admin = db();
    const roster = await players(email);
    const hasExactBirthdate = roster.some(row => row.dob === dob && Boolean(dob));
    const emailOnlyAllowed = roster.length > 0 && roster.every(row => !row.dob);
    if (email !== testEmail && !(hasExactBirthdate || (!dob && emailOnlyAllowed))) return "not_found";

    const bucket = Math.floor(Date.now() / 900000);
    const { error: requestError } = await admin.from("family_link_requests").insert({ email, bucket });
    if (requestError?.code === "23505") return "rate_limited";
    if (requestError) throw new Error("Unable to record setup request");

    const { data, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (linkError || !data?.properties?.hashed_token) throw new Error("Unable to generate family link");
    const link = new URL("https://www.dmvattack.com/family-access");
    link.searchParams.set("token", data.properties.hashed_token);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to: [email], reply_to: "dmvattack@gmail.com", subject: "Set up your DMV Attack Family Portal password",
        text: `Open this one-time link and tap Continue. You will then create and confirm a new password for future sign-ins. Your athlete’s birthdate is only used to request this link; it is not the password.\n\n${link}\n\nDMV Attack Coaching Staff`,
      }),
    });
    if (!response.ok) {
      const { error: releaseError } = await admin.from("family_link_requests").delete()
        .eq("email", email).eq("bucket", bucket);
      if (releaseError) console.error("Family portal could not release failed setup request");
      console.error("Family portal setup email rejected", { status: response.status });
      return "unavailable";
    }
    return "sent";
  } catch {
    console.error("Family portal setup link request failed");
    return "unavailable";
  }
}

function setupNotice(result: "sent" | "not_found" | "rate_limited" | "unavailable") {
  if (result === "sent" || result === "not_found") return "setup_check_email";
  if (result === "rate_limited") return "setup_rate_limited";
  return "setup_unavailable";
}

async function requestPasswordSetup(form: FormData) {
  "use server";
  const email = String(form.get("email") || "").trim().toLowerCase();
  const dob = String(form.get("dob") || "");
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) redirect("/family-access?notice=setup_invalid");
  const result = await requestLink(email, dob);
  redirect(`/family-access?notice=${setupNotice(result)}`);
}

async function confirmLink(form: FormData) {
  "use server";
  const token = String(form.get("token") || "");
  if (!/^[a-f0-9]{48,128}$/i.test(token)) redirect("/family-access?notice=expired");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: "magiclink" });
  redirect(error ? "/family-access?notice=expired" : "/family-access?notice=setup");
}

async function identity() {
  const danteSignature = signedDemo("dante:" + danteExpires);
  if (danteSignature && Date.now() < danteExpires && (await cookies()).get(danteCookie)?.value === danteSignature) {
    return { email: danteEmail, staff: false, testDob: undefined, danteDemo: true };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at || !user.email) {
    const date = new Date().toISOString().slice(0, 10);
    const cookie = (await cookies()).get(demoCookie)?.value;
    const demoSignature = signedDemo(date);
    return demoSignature && cookie === demoSignature ? { email: testEmail, staff: false, testDob: undefined } : null;
  }
  const { data: profile, error } = await db().from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (error) throw new Error("Unable to verify account role.");
  return { testDob: user.app_metadata?.family_test_dob, email: user.email.trim().toLowerCase(), staff: ["OWNER", "ADMIN"].includes(profile?.role || "") };
}

async function confirmRegistration(form: FormData) {
  "use server";
  const user = await identity();
  if (!user || user.staff || "danteDemo" in user || user.email === testEmail) redirect("/family-access");
  const id = String(form.get("id") || "");
  const row = (await players(user.email)).find(player => player.id === id);
  if (!row?.dob || row.dob !== form.get("dob")) redirect("/family-access?notice=registration_changed");
  const { error } = await db().from("family_registration_confirmations").upsert({
    registration_id: id, confirmed_email: user.email, confirmed_dob: row.dob,
    confirmed_at: new Date().toISOString(),
  });
  redirect(error ? "/family-access?notice=registration_error" : "/family-access?notice=registration_confirmed");
}

async function saveChoices(form: FormData) {
  "use server";
  const user = await identity();
  if (!user || user.staff) redirect("/family-access");
  const id = String(form.get("id") || "");
  const allowed = "danteDemo" in user ? id === dantePlayer.id : user.email === testEmail ? id === sampleId : (await players(user.email)).some((row) => row.id === id);
  if (!allowed) redirect("/family-access");
  const raw = [1, 2, 3].map((rank) => String(form.get(`choice${rank}`) || "").trim());
  const choices = raw.filter(Boolean).map(Number);
  if (!raw[0] || !raw[1] || !raw[2] || !sizes.includes(String(form.get("size"))) || raw.some((n) => n && !/^\d{1,2}$/.test(n)) || new Set(choices).size !== choices.length) {
    redirect("/family-access?notice=invalid");
  }
  const admin = db();
  const { error } = await admin.rpc("save_family_uniform", { p_id: id, p_choices: choices, p_size: String(form.get("size")) });
  redirect(error ? "/family-access?notice=locked#jersey-" + id : "/family-access?notice=jersey_saved#jersey-" + id);
}

async function assignNumber(form: FormData) {
  "use server";
  const user = await identity();
  if (!user?.staff) redirect("/family-access");
  const id = String(form.get("id") || "");
  if (id === sampleId || id === dantePlayer.id) redirect("/family-access");
  const number = String(form.get("number") || "").trim();
  if (!/^\d{1,2}$/.test(number)) redirect("/family-access?notice=invalid");
  const { error } = await db().rpc("assign_family_jersey_number", { p_id: id, p_number: Number(number) });
  redirect(error ? "/family-access?notice=conflict" : "/family-access?notice=saved");
}

async function savePlayerProfile(form: FormData) {
  "use server";
  const user = await identity();
  const id = String(form.get("id") || "");
  if (!user || user.staff || "danteDemo" in user || user.email === testEmail || !(await players(user.email)).some((row) => row.id === id)) {
    redirect("/family-access");
  }
  const school = String(form.get("school") || "").trim();
  const position = String(form.get("position") || "").trim();
  const photo = form.get("photo");
  if (!school || school.length > 120 || !position || position.length > 60 ||
      !(photo instanceof File) || photo.size < 12 || photo.size > 750000) {
    redirect("/family-access?notice=profile_input");
  }
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const header = new TextDecoder("ascii").decode(bytes.slice(0, 12));
  const type = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? "jpeg"
    : bytes[0] === 137 && header.slice(1, 4) === "PNG" ? "png"
    : header.startsWith("RIFF") && header.slice(8) === "WEBP" ? "webp" : null;
  if (!type) redirect("/family-access?notice=profile_input");
  const admin = db();
  const storage = admin.storage.from("tryout-headshots");
  const path = `family-profile/${id}/${crypto.randomUUID()}.${type}`;
  const upload = await storage.upload(path, bytes, { contentType: `image/${type}` });
  if (upload.error) redirect("/family-access?notice=profile_error");
  const result = await admin.rpc("complete_accepted_player_profile", {
    p_id: id, p_email: user.email, p_school: school, p_position: position, p_photo: path,
  });
  if (result.error) {
    await storage.remove([path]);
    redirect("/family-access?notice=profile_error");
  }
  redirect("/family-access?notice=profile_saved");
}

async function passwordLogin(form: FormData) {
  "use server";
  const email = String(form.get("email") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  if (email === danteEmail && Date.now() < danteExpires && password.length >= 12 && password.length <= 128) {
    const { data } = await db().auth.admin.getUserById("34a18803-04e6-4c0d-a0c5-ca217a4d574c");
    const saved = data.user?.app_metadata?.family_jersey_demo_password;
    if (data.user?.email === danteEmail && typeof saved === "string" && /^[a-f0-9]{32}:[a-f0-9]{64}$/.test(saved)) {
      const [salt, hash] = saved.split(":");
      if (timingSafeEqual(scryptSync(password, salt, 32), Buffer.from(hash, "hex"))) await openDanteProfile();
    }
  }
  const demo = email === testEmail ? await db().auth.admin.getUserById("b024a892-c1b2-48d0-be53-2a4bd07ee818") : null;
  const birthday = demo?.data.user?.app_metadata?.family_test_dob;
  const demoPassword = typeof birthday === "string" ? birthday.slice(5).replace("-", "") + birthday.slice(0, 4) : null;
  if (demoPassword && password.replaceAll("-", "") === demoPassword && form.get("setup") !== "1") {
    const date = new Date().toISOString().slice(0, 10);
    const signature = signedDemo(date);
    if (signature) {
      (await cookies()).set(demoCookie, signature, {
        httpOnly: true, secure: true, sameSite: "lax", path: "/family-access", maxAge: 86400,
      });
    }
    redirect("/family-access");
  }
  const client = await createClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (!error) redirect("/family-access");
  if (/^\d{8}$/.test(password)) {
    const dob = [password.slice(4), password.slice(0, 2), password.slice(2, 4)].join("-");
    const result = await requestLink(email, dob);
    redirect(`/family-access?notice=${setupNotice(result)}`);
  }
  redirect("/family-access?notice=login_error");
}

async function setFamilyPassword(form: FormData) {
  "use server";
  const user = await identity();
  if (!user || user.staff || "danteDemo" in user) redirect("/family-access");
  const password = String(form.get("password") || "");
  if (password.length < 12 || password.length > 128 || password !== form.get("confirm")) {
    redirect("/family-access?notice=setup_error");
  }
  if (user.email !== testEmail && !(await players(user.email)).length) redirect("/family-access");
  const { error } = await (await createClient()).auth.updateUser({ password });
  redirect(error ? "/family-access?notice=setup_error" : "/family-access?notice=password_saved");
}

async function signOut() {
  "use server";
  const jar = await cookies();
  if (jar.has(danteCookie)) {
    jar.set(danteCookie, "", { path: "/family-access", maxAge: 0 });
    redirect("/family-access");
  }
  (await cookies()).set(demoCookie, "", { path: "/family-access", maxAge: 0 });
  await (await createClient()).auth.signOut();
  redirect("/family-access");
}

export default async function FamilyAccess({ searchParams }: {
  searchParams: Promise<{ token?: string; invite?: string; notice?: string; team?: string; setup?: string }>;
}) {
  const { token, invite, notice, team, setup } = await searchParams;
  // The server-rendered schedule is evaluated once for this request.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const user = token || invite || !process.env.SUPABASE_SECRET_KEY ? null : await identity();
  const roster = !user ? [] : user.staff ? [...await players(), samplePlayer, dantePlayer] : "danteDemo" in user ? [dantePlayer] : user.email === testEmail
    ? [samplePlayer] : await players(user.email);
  const teams = [...new Set(roster.flatMap((row) => row.teams))].sort();
  const { data: submissions, error } = roster.length
    ? await db().from("family_jersey_choices").select("registration_id,choices,final_number,jersey_size").in("registration_id", roster.map((row) => row.id))
    : { data: [], error: null };
  if (error) throw new Error("Unable to load jersey choices.");
  const { data: confirmations, error: confirmationError } = roster.length
    ? await db().from("family_registration_confirmations").select("registration_id,confirmed_email,confirmed_dob")
      .in("registration_id", roster.map(row => row.id))
    : { data: [], error: null };
  if (confirmationError) throw new Error("Unable to load registration confirmations.");
  const confirmed = new Map((confirmations ?? []).map(row => [row.registration_id, row]));
  const saved = new Map((submissions ?? []).map((row) => [row.registration_id, row]));
  const notices: Record<string, string> = {
    setup: "Your email is verified. Set a password below for future visits.",
    setup_error: "Enter matching passwords of 12–128 characters and try again.",
    setup_check_email: "If the registration email matches an accepted player, and the birthdate matches when one is on file, we sent a one-time setup link. Check your inbox and spam. If it doesn’t arrive, use the no-login jersey form below or contact dmvattack@gmail.com for coach review.",
    setup_rate_limited: "A setup link was requested recently. Check your inbox and spam first; wait 15 minutes before requesting another. If there is no email, use the no-login jersey form below or contact dmvattack@gmail.com.",
    setup_unavailable: "We couldn’t send a setup link right now. Your athlete can still submit jersey details using the no-login form below, or contact dmvattack@gmail.com for help.",
    setup_invalid: "Enter a valid date of birth, or leave it blank if one was not collected during registration.",
    password_saved: "Password saved. Your player profile is below.",
    login_error: "That email and password did not sign in. For a first visit or forgotten password, use “Email a password setup link” below. The birthdate requests the link; it is not your saved password.",
    dante_password: "Check your email, birthdate, and matching passwords of at least 12 characters.",
    registration_confirmed: "Registration email and birthdate confirmed.",
    registration_changed: "The birthdate did not match the current registration. Review the details and try again.",
    registration_error: "Unable to save your confirmation. Please try again.",
    requested: "Check your inbox and spam for “Sign in to your DMV Attack Family Portal.” If no link arrives, check the registration email and birthdate, then try again. For help, contact dmvattack@gmail.com.",
    rate_limited: "A setup link was already requested recently. Check the registration email inbox and spam folder before trying again.",
    unavailable: "Email sign-in is temporarily unavailable.",
    expired: "This sign-in link expired or was already used. Request another link below.",
    invalid: "Choose a jersey size and three different numbers from 0 to 99.",
    locked: "Unable to save. Your coach may have finalized the number.",
    conflict: "Unable to assign that number. Check whether it is in use on one of the player’s teams.",
    saved: "Saved.",
    jersey_saved: "Jersey choices and size saved.",
    profile_saved: "Player details and roster photo saved.",
    profile_error: "Unable to save the player profile. Please try again.",
    profile_input: "Enter the school and position, and choose a JPG, PNG, or WebP photo up to 750 KB.",
  };
  const upcomingTournamentCount = tournaments.filter(event => now < Date.parse(event.ends)).length;
  const jerseyReadyCount = roster.filter(row => {
    const record = saved.get(row.id);
    return record?.choices?.length === 3 && Boolean(record.jersey_size);
  }).length;
  return <main className="min-h-screen bg-[#050605] px-4 pb-16 pt-6 text-white sm:px-6 sm:pt-10">
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex items-center justify-between border-b border-white/10 pb-5">
        <a href="/" className="text-sm font-black uppercase tracking-[0.2em]">DMV <span className="text-lime-300">Attack</span></a>
        {user && <form action={signOut}><button className="rounded-full border border-white/15 px-4 py-2 text-xs font-bold text-white/70 hover:border-lime-300">Sign out</button></form>}
      </header>
      {notice && notices[notice] && <p role="status" className="rounded-xl border border-lime-300/30 bg-lime-300/10 p-4 text-sm text-lime-100">{notices[notice]}</p>}
      {invite ? danteLinkValid(invite) ? <section className="mx-auto max-w-xl rounded-3xl border border-white/15 bg-white/[0.035] p-6"><h1 className="text-3xl font-black">Open 18U jersey test</h1><form action={startDanteDemo} className="mt-5 grid gap-4">
        <input type="hidden" name="invite" value={invite} />
        <label className="grid gap-2">Email<input className={field} name="email" type="email" autoComplete="username" required /></label>
        <label className="grid gap-2">Date of birth<input className={field} name="dob" type="date" required /></label>
        <label className="grid gap-2">New password (at least 12 characters)<input className={field} name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label className="grid gap-2">Confirm new password<input className={field} name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <button className={button}>Continue to test profile</button>
      </form></section> : <p>This jersey test link has expired.</p> : token ? <form action={confirmLink} className="mx-auto max-w-xl rounded-3xl border border-white/15 bg-white/[0.035] p-6">
        <h1 className="text-2xl font-black">Confirm your sign-in</h1><p className="mt-2 text-sm text-white/60">Continue to open your DMV Attack family account.</p>
        <input type="hidden" name="token" value={token} /><button className={button+" mt-5"}>Continue to sign in</button>
      </form> : !user ? <>
        <section className="mx-auto max-w-xl rounded-3xl border border-white/15 bg-white/[0.035] p-6 sm:p-8">
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-lime-300">Parent + athlete access</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">DMV Attack Family Hub</h1>
          <p className="mt-3 text-sm leading-6 text-white/60">Sign in to see your team schedule, tournament dates, jersey selections, and player profile in one place.</p>
          {notice && notices[notice] && <p role="status" aria-live="polite" className="mt-5 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm text-amber-100">{notices[notice]}</p>}
          <form action={passwordLogin} className="mt-5 grid gap-3 rounded-xl border border-white/15 p-4">
            <h2 className="font-bold text-lime-300">Sign in</h2>
            <label className="grid gap-2 text-sm">Email used on the athlete’s tryout registration<input className={field} name="email" type="email" autoComplete="username" maxLength={254} required /></label>
            <label className="grid gap-2 text-sm">Your saved password<input className={field} name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
            <button className={button}>Sign in</button>
          </form>
          <details open className="mt-3 rounded-xl border border-white/15 p-4"><summary className="cursor-pointer font-bold text-lime-300">First visit or forgot password? Email a password setup link</summary>
            <form action={requestPasswordSetup} className="mt-4 grid gap-3">
              <label className="grid gap-2 text-sm">Email used on tryout registration<input className={field} name="email" type="email" autoComplete="email" maxLength={254} required /></label>
              <label className="grid gap-2 text-sm">Athlete’s birthdate from registration, if available<input className={field} name="dob" type="date" /></label>
              <p className="text-xs leading-5 text-white/55">If a birthdate is on file, enter it. If the athlete was added directly and no birthdate was collected, leave this blank. We’ll send a one-time link to the registration email so the parent can create a password. The birthdate is not the password.</p>
              <button className={button}>Email a password setup link</button>
            </form>
          </details>
          <section className="mt-3 rounded-xl border border-lime-300/25 bg-lime-300/[0.04] p-4"><h2 className="font-bold text-lime-300">Can’t sign in? Submit jersey information without logging in</h2>
            <p className="mt-3 mb-4 text-sm text-white/60">This form saves the athlete’s details for coach review. It does not require a portal login.</p>
            <FamilyInfoIntake />
          </section>
          <p className="mt-4 text-xs leading-5 text-white/45">Still stuck? Contact <a className="text-lime-300 underline" href="mailto:dmvattack@gmail.com">dmvattack@gmail.com</a> and include the athlete’s name and age group.</p>
        </section>
      </> : <>
        <section className="overflow-hidden rounded-3xl border border-lime-300/25 bg-gradient-to-br from-lime-300/[0.12] via-white/[0.035] to-transparent p-6 sm:p-8">
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-lime-300">{user.staff ? "Coach workspace" : "2027 season · Family hub"}</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div><h1 className="text-3xl font-black sm:text-5xl">{user.staff ? "Jersey requests" : "Your season, in one place."}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/65">{user.staff ? "Review family jersey submissions by team." : "Find your athlete’s team, practice details, tournament calendar, and jersey information here."}</p></div>
            {!user.staff && <a href="#schedule" className={button}>View schedule</a>}
          </div>
          {!user.staff && <nav aria-label="Family hub sections" className="mt-6 flex flex-wrap gap-2">
            <a className="rounded-full border border-white/20 px-4 py-2 text-xs font-bold hover:border-lime-300" href="#my-athletes">My athlete</a>
            <a className="rounded-full border border-white/20 px-4 py-2 text-xs font-bold hover:border-lime-300" href={"#schedule-"+(roster[0]?.id || "")}>Schedule</a>
            <a className="rounded-full border border-white/20 px-4 py-2 text-xs font-bold hover:border-lime-300" href="#jersey">Jersey info</a>
            <a className="rounded-full border border-white/20 px-4 py-2 text-xs font-bold hover:border-lime-300" href={"#help-"+(roster[0]?.id || "")}>Contact coaches</a>
          </nav>}
        </section>
        {!user.staff && <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-white/45">Athletes</p><p className="mt-2 text-2xl font-black">{roster.length}</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-white/45">Teams</p><p className="mt-2 text-lg font-black">{teams.length || "—"}</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-white/45">Upcoming events</p><p className="mt-2 text-2xl font-black">{upcomingTournamentCount}</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-white/45">Jersey info</p><p className="mt-2 text-lg font-black">{jerseyReadyCount}/{roster.length} saved</p></div>
        </section>}
        {user.staff && <form className="flex flex-wrap gap-2"><select className={field} name="team" aria-label="Team" defaultValue={team || ""}><option value="">All teams</option>{teams.map(name => <option key={name}>{name}</option>)}</select><button className={button}>Filter by team</button></form>}
        {!roster.length && <section className="rounded-2xl border border-amber-300/25 bg-amber-300/[0.07] p-5"><h2 className="font-black">No accepted players linked yet</h2><p className="mt-2 text-sm leading-6 text-white/65">Contact <a className="text-lime-300 underline" href="mailto:dmvattack@gmail.com">dmvattack@gmail.com</a> and we’ll help connect the family account to the roster.</p></section>}
        <div id="my-athletes" className="space-y-5">
        {roster.filter(row => !user.staff || !team || row.teams.includes(team)).map(row => {
          const record = saved.get(row.id);
          const confirmation = confirmed.get(row.id);
          const isConfirmed = Boolean(confirmation && confirmation.confirmed_email === row.email && confirmation.confirmed_dob === row.dob);
          const conflicts = user.staff ? (record?.choices ?? []).filter((number: number) => roster.some(other => other.id !== row.id && other.teams.some(name => row.teams.includes(name)) && (saved.get(other.id)?.choices?.includes(number) || saved.get(other.id)?.final_number === number))) : [];
          return <article key={row.id} className="space-y-5 rounded-3xl border border-white/15 bg-white/[0.025] p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-[0.18em] text-lime-300">{row.teams.join(" · ") || "DMV Attack roster"}</p><h2 className="mt-1 text-2xl font-black">{row.name}</h2></div>
              {!user.staff && <a href={"#jersey-"+row.id} className="rounded-xl bg-lime-300 px-4 py-2.5 text-sm font-black text-black">Jersey info</a>}</div>
            {row.id !== sampleId && row.id !== dantePlayer.id && <details className="rounded-2xl border border-white/10 bg-black/25 p-4" open={notice === "registration_changed"}>
              <summary className="cursor-pointer text-sm font-bold">Registration confirmation · {isConfirmed ? "Confirmed" : "Needs review"}</summary>
              <div className="mt-3 space-y-2 text-sm text-white/65"><p>Registration email: {row.email || "Missing"}</p><p>Athlete birthdate: {row.dob ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(row.dob)) : "Missing"}</p>
              {!user.staff && <div className="flex flex-wrap gap-3 pt-2">{!isConfirmed && row.dob && <form action={confirmRegistration}><input type="hidden" name="id" value={row.id} /><input type="hidden" name="dob" value={row.dob} /><button className={button}>Confirm registration details</button></form>}<a className="self-center text-lime-300 underline" href="mailto:dmvattack@gmail.com?subject=DMV%20Attack%20registration%20correction">Request a correction</a></div>}</div>
            </details>}
            {!user.staff && <FamilySchedule teams={row.teams} athlete={row.name} now={now} id={row.id} />}
            {!user.staff && <section id={"jersey-"+row.id} className="scroll-mt-6 rounded-2xl border border-white/10 bg-black/30 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-[0.18em] text-lime-300">Player details</p><h3 className="mt-1 text-lg font-black">Jersey + profile</h3></div>{record?.choices?.length === 3 && record.jersey_size && <span className="rounded-full bg-lime-300/15 px-3 py-1 text-xs font-bold text-lime-200">Saved</span>}</div>
              {record?.final_number != null && <p className="mt-3 text-sm">Assigned number <strong>{record.final_number}</strong></p>}
              {record?.choices?.length === 3 && record.jersey_size && <p role="status" className="mt-3 rounded-xl border border-lime-300/25 bg-lime-300/[0.06] p-3 text-sm text-lime-100">Ranked choices: {record.choices.join(" · ")} <span className="mx-1 text-white/30">|</span> Size: {record.jersey_size.startsWith("Y") ? "Youth " : "Adult "}{record.jersey_size.slice(1)}</p>}
              {notice === "locked" && <p role="alert" className="mt-2 text-sm text-amber-200">{notices.locked}</p>}
              {!user.staff && record?.final_number == null && <form action={saveChoices} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="id" value={row.id} />
                {[1, 2, 3].map(rank => <label key={rank} className="grid gap-1 text-sm">Choice {rank}<input className={field} name={`choice${rank}`} type="number" min="0" max="99" required defaultValue={record?.choices?.[rank-1]} /></label>)}
                <label className="grid gap-1 text-sm">Jersey size<select className={field} name="size" required defaultValue={record?.jersey_size || ""}><option value="">Select size</option>{sizes.map(size => <option key={size} value={size}>{size.startsWith("Y") ? "Youth" : "Adult"} {size.slice(1)}</option>)}</select></label>
                <button className={button+" self-end"}>Save jersey choices</button>
              </form>}
            </section>}
            {user.staff && <section className="grid gap-3 rounded-2xl border border-white/10 bg-black/25 p-4 sm:grid-cols-2"><p>Jersey size: {record?.jersey_size || "Pending"}</p><p>Ranked choices: {record?.choices?.join(", ") || "Pending"}</p>{conflicts.length > 0 && <p className="text-amber-200">Shared preferences {conflicts.join(", ")}</p>}{record && row.id !== sampleId && row.id !== dantePlayer.id && <form action={assignNumber} className="flex flex-wrap gap-2"><input type="hidden" name="id" value={row.id} /><input className={field} name="number" type="number" min="0" max="99" required aria-label="Final jersey number" /><button className={button}>Assign number</button></form>}</section>}
            {!user.staff && <section id={"help-"+row.id} className="rounded-2xl border border-white/10 p-4"><h3 className="font-black">Need help during the season?</h3><p className="mt-1 text-sm text-white/55">Ask about schedule changes, attendance, travel, or your player’s account.</p><a className="mt-3 inline-flex rounded-xl border border-white/20 px-4 py-2.5 text-sm font-bold text-lime-200 hover:border-lime-300" href={coachMessage("family support", row.name)}>Email the coaching staff</a></section>}
          </article>;
        })}
        </div>
      </>}
    </div>
  </main>;
}