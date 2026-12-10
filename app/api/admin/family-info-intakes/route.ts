import { NextResponse } from "next/server";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { sameOrigin } from "@/lib/admin/api";

export const runtime = "nodejs";

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Server configuration incomplete");
  return createAdmin(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function staffUser() {
  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return null;
  const { data: profile, error } = await session.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return !error && profile && ["OWNER", "ADMIN", "COACH"].includes(profile.role) ? user : null;
}

export async function GET() {
  const staff = await staffUser();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  try {
    const admin = adminClient();
    const { data, error } = await admin.from("family_info_intakes")
      .select("id,athlete_first_name,athlete_last_name,contact_email,date_of_birth,age_group,jersey_choices,jersey_size,review_status,linked_registration_id,created_at")
      .order("created_at", { ascending: false }).limit(500);
    if (error) throw error;

    const { data: assignments, error: assignmentError } = await admin.from("roster_assignments")
      .select("tryout_submission_id,teams!inner(name,age_group,season)")
      .eq("teams.season", "2027").in("roster_status", ["ACCEPTED", "ACTIVE"]);
    if (assignmentError) throw assignmentError;
    const ids = [...new Set((assignments ?? []).map((row) => row.tryout_submission_id))];
    let roster: { id: string; athlete_first_name: string; athlete_last_name: string; date_of_birth: string; age_group: string }[] = [];
    if (ids.length) {
      const { data: players, error: playerError } = await admin.from("tryout_submissions")
        .select("id,athlete_first_name,athlete_last_name,date_of_birth,age_group")
        .in("id", ids).limit(500);
      if (playerError) throw playerError;
      roster = players ?? [];
    }
    return NextResponse.json({ submissions: data ?? [], roster }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to load family submissions and accepted roster." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const staff = await staffUser();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  try {
    const body = await request.json();
    const id = String(body.id ?? "");
    const status = String(body.review_status ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ error: "Choose a valid submission." }, { status: 400 });
    }
    const admin = adminClient();

    if (status !== "confirmed") {
      if (!["pending", "needs_follow_up"].includes(status)) {
        return NextResponse.json({ error: "Choose a valid review status." }, { status: 400 });
      }
      const { error } = await admin.from("family_info_intakes").update({
        review_status: status,
        reviewed_at: new Date().toISOString(),
        reviewed_by: staff.id,
      }).eq("id", id);
      if (error) throw error;
      return NextResponse.json({ saved: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const registrationId = String(body.registration_id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(registrationId)) {
      return NextResponse.json({ error: "Select the matching accepted player before confirming." }, { status: 400 });
    }

    const { data: intake, error: intakeError } = await admin.from("family_info_intakes")
      .select("id,jersey_choices,jersey_size,review_status,linked_registration_id")
      .eq("id", id).maybeSingle();
    if (intakeError) throw intakeError;
    if (!intake) return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    if (intake.linked_registration_id) {
      return NextResponse.json({ error: "This submission is already linked to a player. Refresh the page to review it." }, { status: 409 });
    }

    const { data: assignment, error: assignmentError } = await admin.from("roster_assignments")
      .select("tryout_submission_id,teams!inner(season)")
      .eq("tryout_submission_id", registrationId).eq("teams.season", "2027")
      .in("roster_status", ["ACCEPTED", "ACTIVE"]).limit(1).maybeSingle();
    if (assignmentError) throw assignmentError;
    if (!assignment) {
      return NextResponse.json({ error: "That player is not on an accepted 2027 roster. Refresh and select an accepted player." }, { status: 409 });
    }

    const { data: existing, error: choiceReadError } = await admin.from("family_jersey_choices")
      .select("final_number").eq("registration_id", registrationId).maybeSingle();
    if (choiceReadError) throw choiceReadError;
    if (existing?.final_number !== null && existing?.final_number !== undefined) {
      return NextResponse.json({ error: "A final jersey number is already assigned. Contact an owner before changing these choices." }, { status: 409 });
    }

    const values = { choices: intake.jersey_choices, jersey_size: intake.jersey_size, updated_at: new Date().toISOString() };
    const choiceResult = existing
      ? await admin.from("family_jersey_choices").update(values).eq("registration_id", registrationId)
      : await admin.from("family_jersey_choices").insert({ registration_id: registrationId, ...values });
    if (choiceResult.error) throw choiceResult.error;

    const { error: updateError } = await admin.from("family_info_intakes").update({
      review_status: "confirmed",
      linked_registration_id: registrationId,
      reviewed_at: new Date().toISOString(),
      reviewed_by: staff.id,
    }).eq("id", id).is("linked_registration_id", null);
    if (updateError) throw updateError;

    return NextResponse.json({ saved: true, linked: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to save this review. Refresh and try again; if it continues, contact an owner." }, { status: 500 });
  }
}
