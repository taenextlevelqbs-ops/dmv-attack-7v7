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
    const { data, error } = await adminClient().from("family_info_intakes")
      .select("id,athlete_first_name,athlete_last_name,contact_email,date_of_birth,age_group,jersey_choices,jersey_size,review_status,created_at")
      .order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return NextResponse.json({ submissions: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to load family submissions." }, { status: 500 });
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
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["pending", "confirmed", "needs_follow_up"].includes(status)) {
      return NextResponse.json({ error: "Choose a valid review status." }, { status: 400 });
    }
    const { error } = await adminClient().from("family_info_intakes").update({
      review_status: status,
      reviewed_at: new Date().toISOString(),
      reviewed_by: staff.id,
    }).eq("id", id);
    if (error) throw error;
    return NextResponse.json({ saved: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to update review status." }, { status: 500 });
  }
}
