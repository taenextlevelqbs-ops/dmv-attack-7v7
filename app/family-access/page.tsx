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
  { dates: "Feb 27–28", name: "Duel in the DMV", location: "Upper Marlboro, MD", ends: "2027-03-01T00:00:00-05:00" },
  { dates: "Mar 13–14", name: "Music City Mayhem", location: "Murfreesboro, TN", ends: "2027-03-15T00:00:00-04:00" },
  { dates: "Mar 20–21", name: "Football City Clash", location: "Rock Hill, SC", ends: "2027-03-22T00:00:00-04:00" },
  { dates: "Apr 3–4", name: "Virginia Frenzy", location: "Gainesville, VA", ends: "2027-04-05T00:00:00-04:00" },
  { dates: "Apr 10–11", name: "PA Classic", location: "West Bradford Township, PA", ends: "2027-04-12T00:00:00-04:00" },
  { dates: "May 1–2", name: "National Championship", location: "Indianapolis, IN", ends: "2027-05-03T00:00:00-04:00" },
];

function FamilySchedule({ teams, now }: { teams: string[]; now: number }) {
  const practiceTimes = [...new Set(teams.flatMap(name => {
    if (/^(12U|14U)\b/i.test(name)) return ["2:00–3:00 p.m."];
    if (/^(15U|18U)\b/i.test(name)) return ["3:00–4:15 p.m."];
    return [];
  }))];
  const showPractice = practiceTimes.length > 0 && now < Date.parse("2026-12-20T16:15:00-05:00");
  const upcoming = tournaments.filter(event => now < Date.parse(event.ends));
  return <div className="space-y-4">
    <section className="space-y-1 rounded-lg border border-white/20 bg-white/5 p-4">
      <h3 className="font-bold text-lime-300">Next practice</h3>
      {showPractice ? <>
        <p className="font-semibold">Sunday, December 20 · {practiceTimes.join(" and ")} Eastern</p>
        <p>Weather permitting</p>
        <p>Independence High School</p>
        <a className="underline" href="https://www.google.com/maps/search/?api=1&amp;query=23115+Learning+Circle+Ashburn+VA+20148">23115 Learning Circle, Ashburn, VA 20148</a>
      </> : <p>Practice time to be announced.</p>}
    </section>
    <details className="rounded-lg border border-white/20 p-4">
      <summary className="cursor-pointer font-bold text-lime-300">2027 tournament schedule</summary>
      {upcoming.length ? <ul className="mt-3 divide-y divide-white/20">
        {upcoming.map(event => <li key={event.name} className="py-2">
          <p className="text-sm font-semibold text-lime-300">{event.dates}</p>
          <p className="font-semibold">{event.name}</p>
          <p className="text-sm text-neutral-300">{event.location}</p>
        </li>)}
      </ul> : <p className="mt-2">No upcoming tournaments posted.</p>}
    </details>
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

async function requestLink(email: string, dob: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.DMV_ATTACK_EMAIL_FROM || "DMV Attack 7v7 <notifications@dmvattack.com>";
  let result: "sent" | "rate_limited" | "unavailable" = "unavailable";
  if (key && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    try {
      const admin = db();
      const ids = (await players(email)).map(row => row.id);
      const { data: matches, error: birthdayError } = ids.length && /^\d{4}-\d{2}-\d{2}$/.test(dob)
        ? await admin.from("tryout_submissions").select("id").in("id", ids).eq("date_of_birth", dob).limit(1)
        : { data: [], error: null };
      if (birthdayError) throw new Error("Unable to verify birthday");
      const eligible = email === testEmail || Boolean(matches?.length);
      if (eligible) {
        const bucket = Math.floor(Date.now() / 900000);
        const { error } = await admin.from("family_link_requests").insert({ email, bucket });
        if (error?.code === "23505") result = "rate_limited";
        if (error && error.code !== "23505") throw new Error("Unable to record setup request");
        if (!error) {
          let stage = "link_generation";
          let release = true;
          try {
          const { data, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
          if (linkError || !data?.properties?.hashed_token) throw new Error("Unable to generate family link");
          const link = new URL("https://www.dmvattack.com/family-access");
          link.searchParams.set("token", data.properties.hashed_token);
          stage = "email_delivery";
          // Ambiguous transport failures may have delivered mail; retain the throttle.
          release = false;
          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              from, to: [email], reply_to: "dmvattack@gmail.com", subject: "Sign in to your DMV Attack Family Portal",
              text: `Open this one-time link and tap Continue to sign in.\n\n${link}\n\nDMV Attack Coaching Staff`,
            }),
          });
          if (!response.ok) {
            // Only definite client rejection permits an immediate retry; retain throttle for 429/5xx.
            release = response.status >= 400 && response.status < 500 && response.status !== 429;
            console.error("Family portal setup email rejected", { status: response.status });
            result = "unavailable";
          } else result = "sent";
          } catch {
            console.error("Family portal setup failed", { stage });
          } finally {
            if (release) {
              try {
                const { error: releaseError } = await admin.from("family_link_requests").delete().eq("email", email).eq("bucket", bucket);
                if (releaseError) console.error("Family portal could not release failed setup request");
              } catch {
                console.error("Family portal could not release failed setup request");
              }
            }
          }
        }
      }
    } catch {
      console.error("Family portal link request failed");
    }
  }
  redirect(`/family-access?notice=${result}`);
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
    await requestLink(email, dob);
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
    password_saved: "Password saved. Your player profile is below.",
    login_error: "Check your email and password. To set or reset your password, enter the athlete’s birthdate as eight digits.",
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
  return <main className="min-h-screen bg-black px-4 py-12 text-white">
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-3xl font-black">{user?.staff ? "Jersey Number Requests" : "DMV Attack Family Portal"}</h1>
      {notice && notices[notice] && <p role="status">{notices[notice]}</p>}
      {invite ? danteLinkValid(invite) ? <form action={startDanteDemo}>
        <input type="hidden" name="invite" value={invite} />
        <label className="grid gap-2">Email<input className={field} name="email" type="email" autoComplete="username" required /></label>
        <label className="grid gap-2">Date of birth<input className={field} name="dob" type="date" required /></label>
        <label className="grid gap-2">New password (at least 12 characters)<input className={field} name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label className="grid gap-2">Confirm new password<input className={field} name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <button className={button}>Open 18U jersey test</button>
      </form> : <p>This jersey test link has expired.</p> : token ? <form action={confirmLink}>
        <input type="hidden" name="token" value={token} />
        <button className={button}>Continue to sign in</button>
      </form> : !user ? <><FamilyInfoIntake /><details className="rounded-xl border border-white/20 p-4"><summary className="cursor-pointer font-semibold text-lime-300">Already have a family portal password? Sign in</summary><form action={passwordLogin} className="mt-4 grid gap-3">
        {setup === "1" && <input type="hidden" name="setup" value="1" />}
        <label className="grid gap-2">Email used on the athlete’s tryout registration
          <input className={field} name="email" type="email" autoComplete="username" maxLength={254} required />
        </label>
        <label className="grid gap-2">Password
          <input className={field} name="password" type="password" autoComplete="current-password" maxLength={128} aria-describedby="family-password-help" required />
        </label>
        <p id="family-password-help">First visit or forgot your password? Enter the athlete’s birthdate from registration as eight digits, for example 06011997. We’ll email you a link to create a new password.</p>
        <button className={button}>Sign in</button>
      </form></details></> : <>
        <form action={signOut}><button className="underline">Sign out</button></form>
        {!user.staff && !("danteDemo" in user) && roster.length > 0 && <details open={notice === "setup" || notice === "setup_error"}>
          <summary>Set your family password</summary>
          <form action={setFamilyPassword} className="grid gap-3">
            <label>New password (12 characters minimum)<input className={field+" block w-full"} type="password" autoComplete="new-password" name="password" minLength={12} maxLength={128} required /></label>
            <label>Confirm password<input className={field+" block w-full"} type="password" autoComplete="new-password" name="confirm" required /></label>
            <button className={button}>Save password</button>
          </form>
        </details>}
        {user.staff && <form className="flex flex-wrap gap-2">
          <select className={field} name="team" aria-label="Team" defaultValue={team || ""}>
            <option value="">All teams</option>{teams.map((name) => <option key={name}>{name}</option>)}
          </select><button className={button}>Filter by team</button>
        </form>}
        {!roster.length && <p>No accepted players are linked to this email. Contact dmvattack@gmail.com for help.</p>}
        {roster.filter((row) => !user.staff || !team || row.teams.includes(team)).map((row) => {
          const record = saved.get(row.id);
          const confirmation = confirmed.get(row.id);
          const isConfirmed = Boolean(confirmation && confirmation.confirmed_email === row.email && confirmation.confirmed_dob === row.dob);
          const conflicts = user.staff ? (record?.choices ?? []).filter((number: number) => roster.some((other) =>
            other.id !== row.id && other.teams.some((name) => row.teams.includes(name)) &&
            (saved.get(other.id)?.choices?.includes(number) || saved.get(other.id)?.final_number === number))) : [];
          return <section key={row.id} className="space-y-3 rounded-xl border border-white/20 p-4">
            <h2 className="text-xl font-bold">{row.name}</h2>
            <p>{row.teams.join(" · ")}</p>
            {row.id !== sampleId && row.id !== dantePlayer.id && <section className="space-y-2 rounded-lg border border-white/20 p-4">
              <h3 className="font-bold text-lime-300">Registration confirmation</h3>
              <p>{isConfirmed ? "Confirmed by family" : row.dob ? "Awaiting family confirmation" : "Birthdate missing"}</p>
              <p>Registration email {row.email || "Missing"}</p>
              <p>Athlete’s birthdate {row.dob ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(row.dob)) : "Missing"}</p>
              {!user.staff && <>
                {!isConfirmed && row.dob && <form action={confirmRegistration}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="dob" value={row.dob} />
                  <button className={button}>Confirm email and birthdate</button>
                </form>}
                <a className="underline" href="mailto:dmvattack@gmail.com?subject=DMV%20Attack%20registration%20correction">Request a correction</a>
              </>}
            </section>}
            {!user.staff && <FamilySchedule teams={row.teams} now={now} />}
            {user.staff === false && !("danteDemo" in user) && user.email !== testEmail && <details>
              <summary className="cursor-pointer font-bold text-lime-300">Complete player profile</summary>
              <form action={savePlayerProfile} className="mt-3 grid gap-3">
                <input type="hidden" name="id" value={row.id} />
                <label className="grid gap-1">School<input className={field} name="school" required maxLength={120} /></label>
                <label className="grid gap-1">Primary position<input className={field} name="position" required maxLength={60} /></label>
                <label className="grid gap-1">Roster photo (JPG, PNG, or WebP, up to 750 KB)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
                <button className={button}>Save player profile</button>
              </form>
            </details>}
            {!user.staff && <div id={"jersey-" + row.id} className="scroll-mt-24">
              {record?.choices?.length === 3 && record.jersey_size && <p role="status" className="rounded-lg border border-lime-400/40 bg-lime-400/10 p-3 text-sm text-lime-200">Jersey choices saved. Your coaches can see your ranked numbers and size.</p>}
              {notice === "locked" && <p role="alert" className="mt-2 text-sm text-amber-200">{notices.locked}</p>}
            </div>}
            {record?.final_number != null && <p>Assigned number {record.final_number}</p>}
            {user.staff ? <>
              <p>Jersey size {record?.jersey_size || "Pending"}</p>
              <p>Ranked choices {record?.choices?.join(", ") || "Pending"}</p>
              {conflicts.length > 0 && <p className="text-amber-200">Shared preferences {conflicts.join(", ")}</p>}
              {record && row.id !== sampleId && row.id !== dantePlayer.id && <form action={assignNumber} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={row.id} />
                <input className={field} name="number" type="number" min="0" max="99" required aria-label="Final jersey number" />
                <button className={button}>Assign number</button>
              </form>}
            </> : record?.final_number == null && <form action={saveChoices} className="grid gap-3">
              <input type="hidden" name="id" value={row.id} />
              {[1, 2, 3].map((rank) => <label key={rank} className="grid gap-1">
                Choice {rank}
                <input className={field} name={`choice${rank}`} type="number" min="0" max="99" required defaultValue={record?.choices?.[rank - 1]} />
              </label>)}
              <label className="grid gap-1">Jersey size<select className={field} name="size" required defaultValue={record?.jersey_size || ""}><option value="">Select size</option>{sizes.map(size => <option key={size} value={size}>{size.startsWith("Y") ? "Youth" : "Adult"} {size.slice(1)}</option>)}</select></label>
              <button className={button}>Save jersey choices</button>
            </form>}
          </section>;
        })}
      </>}
    </div>
  </main>;
}
