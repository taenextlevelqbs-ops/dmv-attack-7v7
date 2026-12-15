import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { allRows } from "@/lib/admin/pagination";
import { privateHeaders } from "@/lib/admin/api";

export const dynamic = "force-dynamic";

// Read-only aggregation: acceptance, registration, payment and family writes stay
// in their existing, independently authorized endpoints.
export async function GET(request: Request) {
  const respond = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: privateHeaders });
  try {
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) return respond({ error: "Sign in required" }, 401);
    const { data: profile } = await client.from("profiles").select("role").eq("id", user.id).single();
    if (!profile || !["OWNER", "ADMIN"].includes(profile.role)) return respond({ error: "Staff access required" }, 403);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, secret = process.env.SUPABASE_SECRET_KEY;
    if (!url || !secret) return respond({ error: "Server configuration unavailable" }, 503);
    const db = createAdmin(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const includeJerseyIntakes = new URL(request.url).searchParams.get("view") === "jerseys";
    const [registrations, teams, assignments, families, athletes, coaches, staff, jerseys, confirmations, jerseyIntakes] = await Promise.all([
      allRows((start, end) => db.from("tryout_submissions").select("id,tryout_id,athlete_first_name,athlete_last_name,age_group,primary_position,secondary_position,date_of_birth,graduation_year,school,status,referral_source,linked_athlete_id,linked_family_id,parent_email,parent_guardian_name,headshot_path,submitted_at").order("id").range(start, end)),
      allRows((start, end) => db.from("teams").select("id,name,age_group,season,active").eq("season", "2027").eq("active", true).order("id").range(start, end)),
      allRows((start, end) => db.from("roster_assignments").select("id,team_id,tryout_submission_id,roster_status").order("id").range(start, end)),
      db.from("families").select("id", { count: "exact", head: true }),
      db.from("athletes").select("id", { count: "exact", head: true }),
      allRows((start, end) => db.from("team_coaches").select("id,team_id,coach_id").order("id").range(start, end)),
      allRows((start, end) => db.from("profiles").select("id,first_name,last_name").order("id").range(start, end)),
      allRows((start, end) => db.from("family_jersey_choices").select("registration_id,choices,jersey_size,final_number,updated_at").order("registration_id").range(start, end)),
      allRows((start, end) => db.from("family_registration_confirmations").select("registration_id,confirmed_email,confirmed_dob,confirmed_at").order("registration_id").range(start, end)),
      includeJerseyIntakes
        ? allRows((start, end) => db.from("family_info_intakes")
          .select("id,athlete_first_name,athlete_last_name,age_group,jersey_choices,jersey_size,review_status,created_at")
          .is("linked_registration_id", null).order("id").range(start, end))
        : null,
    ]);
    const problems: string[] = [];
    for (const [label, result] of [["Registrations", registrations], ["Teams", teams], ["Roster assignments", assignments], ["Families", families], ["Athlete profiles", athletes], ["Coach assignments", coaches], ["Coach names", staff], ["Jersey submissions", jerseys], ["Family confirmations", confirmations]] as const) {
      if (result.error) problems.push(`${label} unavailable. Retry or review setup.`);
    }
    if (jerseyIntakes?.error) problems.push("Family jersey forms unavailable. Refresh to retry.");
    const teamIds = new Set((teams.data || []).map(t => t.id));
    const activeAssignments = assignments.error || teams.error ? null : (assignments.data || []).filter(a => teamIds.has(a.team_id));
    const names = new Map((staff.data || []).map(p => [p.id, [p.first_name, p.last_name].filter(Boolean).join(" ") || "Name not recorded"]));
    // Signed links keep athlete uploads private while displaying them to staff.
    const photoPaths = [...new Set((registrations.data || []).map(r => r.headshot_path).filter((p): p is string => Boolean(p)))];
    const photoUrls = new Map<string, string>();
    if (photoPaths.length) {
      const { data: photos, error: photoError } = await db.storage
        .from("tryout-headshots").createSignedUrls(photoPaths, 60 * 60);
      if (photoError) problems.push("Athlete photos unavailable. Refresh to retry.");
      for (const photo of photos || []) {
        if (photo.path && photo.signedUrl && !photo.error) photoUrls.set(photo.path, photo.signedUrl);
      }
    }
    const jerseyByRegistration = new Map((jerseys.data || []).map(row => [row.registration_id, row]));
    const confirmationByRegistration = new Map((confirmations.data || []).map(row => [row.registration_id, row]));
    return respond({
      fetched_at: new Date().toISOString(), problems,
      registrations: registrations.error ? null : (registrations.data || []).map(({ headshot_path, ...r }) => ({
        ...r,
        jersey: jerseys.error ? undefined : jerseyByRegistration.get(r.id) ?? null,
        confirmed_at: confirmations.error ? undefined : (() => {
          const confirmation = confirmationByRegistration.get(r.id);
          return confirmation && confirmation.confirmed_email === r.parent_email?.trim().toLowerCase()
            && confirmation.confirmed_dob === r.date_of_birth ? confirmation.confirmed_at : null;
        })(),
        has_headshot: Boolean(headshot_path), headshot_url: headshot_path ? photoUrls.get(headshot_path) ?? null : null })),
      teams: teams.error ? null : (teams.data || []).map(t => ({ ...t, coaches: coaches.error || staff.error ? null : (coaches.data || []).filter(c => c.team_id === t.id).map(c => names.get(c.coach_id) || "Name unavailable") })),
      assignments: activeAssignments,
      ...(jerseyIntakes && { jersey_intakes: jerseyIntakes.error ? null : jerseyIntakes.data ?? [] }),
      family_count: families.error ? null : families.count,
      athlete_count: athletes.error ? null : athletes.count,
    });
  } catch {
    return respond({ error: "Unable to load season records. Refresh to retry." }, 503);
  }
}
