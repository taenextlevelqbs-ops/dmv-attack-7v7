import { NextResponse } from "next/server";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { sameOrigin } from "@/lib/admin/api";

export const runtime = "nodejs";
const divisions = ["12U", "13U", "14U", "15U", "18U"];
const sizes = ["YXS","YS","YM","YL","YXL","AS","AM","AL","AXL","A2XL","A3XL","A4XL"];

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Server configuration incomplete");
  return createAdmin(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && date <= new Date();
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Please open the form directly from dmvattack.com and try again." }, { status: 403 });
  try {
    const body = await request.json();
    // Quietly accept bot submissions without saving them.
    if (typeof body.website === "string" && body.website.trim()) {
      return NextResponse.json({ message: "Information saved for coach review." }, { status: 201 });
    }

    const first = String(body.first_name ?? "").trim();
    const last = String(body.last_name ?? "").trim();
    const email = String(body.contact_email ?? "").trim().toLowerCase();
    const dob = String(body.date_of_birth ?? "");
    const division = String(body.age_group ?? "").trim().toUpperCase();
    const size = String(body.jersey_size ?? "").trim().toUpperCase();
    const raw = [body.choice1, body.choice2, body.choice3].map((value) => String(value ?? "").trim());
    const choices = raw.map(Number);

    if (first.length < 1 || first.length > 60 || last.length < 1 || last.length > 60 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        !validDate(dob) || !divisions.includes(division) || !sizes.includes(size) ||
        raw.some((value) => !/^\d{1,2}$/.test(value)) ||
        choices.some((value) => value < 0 || value > 99) || new Set(choices).size !== 3) {
      return NextResponse.json({ error: "Check each field. Enter three different jersey numbers from 0 to 99." }, { status: 400 });
    }

    const { error } = await adminClient().from("family_info_intakes").insert({
      athlete_first_name: first,
      athlete_last_name: last,
      contact_email: email,
      date_of_birth: dob,
      age_group: division,
      jersey_choices: choices,
      jersey_size: size,
    });
    if (error) throw error;

    return NextResponse.json({
      message: "Information saved for coach review. If an email, birthday, or name differs from the tryout registration, that’s okay—a coach will confirm it.",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "We couldn’t save your information right now. Please try again or contact your coach." }, { status: 500 });
  }
}
