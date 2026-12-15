import { NextResponse } from "next/server";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { privateHeaders, sameOrigin } from "@/lib/admin/api";
import { createClient } from "@/lib/supabase/server";

const sizes = new Set(["YXS", "YS", "YM", "YL", "YXL", "AS", "AM", "AL", "AXL", "A2XL", "A3XL", "A4XL"]);

export async function POST(request: Request) {
  const respond = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: privateHeaders });
  if (!sameOrigin(request)) return respond({ error: "Open the jersey page directly and try again." }, 403);

  try {
    const session = await createClient();
    const { data: { user } } = await session.auth.getUser();
    if (!user) return respond({ error: "Sign in required." }, 401);
    const { data: profile } = await session.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (!profile || !["OWNER", "ADMIN"].includes(profile.role)) return respond({ error: "Staff access required." }, 403);

    const body = await request.json().catch(() => null);
    const id = body?.registration_id;
    const choices: unknown = body?.choices;
    const size: unknown = body?.jersey_size;
    const expected: unknown = body?.updated_at;
    if (typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
        !Array.isArray(choices) || choices.length !== 3 ||
        !choices.every(n => Number.isInteger(n) && n >= 0 && n <= 99) || new Set(choices).size !== 3 ||
        typeof size !== "string" || !sizes.has(size) ||
        (expected !== null && (typeof expected !== "string" || !Number.isFinite(Date.parse(expected))))) {
      return respond({ error: "Choose a player and size, then enter three different numbers from 0 to 99." }, 400);
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!url || !secret) return respond({ error: "Jersey entry is temporarily unavailable." }, 503);
    const db = createAdmin(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: assignment, error: assignmentError } = await db.from("roster_assignments")
      .select("tryout_submission_id,teams!inner(season,active)")
      .eq("tryout_submission_id", id).eq("teams.season", "2027").eq("teams.active", true)
      .in("roster_status", ["ACCEPTED", "ACTIVE"]).limit(1).maybeSingle();
    if (assignmentError) throw assignmentError;
    if (!assignment) return respond({ error: "This player no longer has an active roster spot." }, 409);

    const values = { choices, jersey_size: size, updated_at: new Date().toISOString() };
    const table = db.from("family_jersey_choices");
    const { data: saved, error } = await (expected === null
      ? table.insert({ registration_id: id, ...values })
      : table.update(values).eq("registration_id", id).is("final_number", null).eq("updated_at", expected)
    ).select("choices,jersey_size,final_number,updated_at").maybeSingle();
    if (error?.code === "23505" || (!error && !saved)) {
      return respond({ error: "The jersey entry changed or a final number was assigned. Refresh before editing." }, 409);
    }
    if (error) throw error;
    return respond({ jersey: saved });
  } catch {
    return respond({ error: "Couldn’t save jersey preferences. Refresh and try again." }, 500);
  }
}
