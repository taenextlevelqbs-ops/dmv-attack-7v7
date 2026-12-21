import { ownerApi, sameOrigin, privateHeaders } from "@/lib/admin/api";
import { seasonPaymentMode } from "@/lib/finance/season-payment.mjs";
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });
export async function GET() {
  try {
    const auth = await ownerApi();
    if (!auth) return response({ error: "Owner access required." }, 403);
    if (seasonPaymentMode(process.env) === "disabled") return response({ enabled: false, reviews: [], notifications: [] });
    const [reviews, notifications] = await Promise.all([
      auth.admin.from("season_payment_attempts").select("id,athlete_name,parent_email,age_group,amount_cents,created_at").eq("state","REVIEW").order("created_at",{ascending:false}).limit(100),
      auth.admin.from("season_payment_notifications").select("id,audience,state,attempts,created_at,payload").order("created_at",{ascending:false}).limit(100),
    ]);
    if (reviews.error || notifications.error) throw new Error("Review data unavailable");
    return response({ enabled: true, reviews: reviews.data, notifications: notifications.data });
  } catch { return response({ error: "Unable to load season payment review." }, 503); }
}
export async function POST(request: Request) {
  if (!sameOrigin(request)) return response({ error: "Request origin rejected." }, 403);
  try {
    const auth = await ownerApi();
    if (!auth) return response({ error: "Owner access required." }, 403);
    if (seasonPaymentMode(process.env) === "disabled") return response({ error: "Review is disabled." }, 503);
    const body = await request.json();
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) return response({ error: "Invalid request." }, 400);
    const { error } = await auth.admin.from("season_payment_attempts").update({ state: "RESOLVED" }).eq("id", body.id).eq("state","REVIEW");
    if (error) throw error;
    return response({ success: true });
  } catch { return response({ error: "Unable to update review." }, 503); }
}
