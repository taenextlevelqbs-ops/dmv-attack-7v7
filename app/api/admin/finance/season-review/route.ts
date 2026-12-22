import { ownerApi, sameOrigin, privateHeaders } from "@/lib/admin/api";
import { seasonPaymentMode } from "@/lib/finance/season-payment.mjs";
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });
export async function GET() {
  try {
    const auth = await ownerApi();
    if (!auth) return response({ error: "Owner access required." }, 403);
    if (seasonPaymentMode(process.env) === "disabled") return response({ enabled: false, reviews: [], notifications: [] });
    const [reviews, notifications, pending] = await Promise.all([
      auth.admin.from("season_payment_attempts").select("id,athlete_name,parent_email,age_group,amount_cents,created_at").eq("state","REVIEW").order("created_at",{ascending:false}).limit(100),
      auth.admin.from("season_payment_notifications").select("id,audience,state,attempts,created_at,payload").order("created_at",{ascending:false}).limit(100),
      auth.admin.from("team_fee_checkouts").select("id,account_id,amount_cents,refunded_cents,status,paid,created_at").eq("unmatched",true).eq("paid",true).is("account_id",null).order("created_at",{ascending:false}).limit(100),
    ]);
    if (reviews.error || notifications.error || pending.error) throw new Error("Review data unavailable");
    const unallocated = (pending.data || []).filter(row=>row.account_id===null && row.paid);
    const details = unallocated.length ? await auth.admin.from("season_payment_attempts").select("id,athlete_name,parent_email,age_group").in("id",unallocated.map(row=>row.id)) : {data:[],error:null};
    if(details.error) throw new Error("Payment details unavailable");
    const attempts = new Map((details.data || []).map(row=>[row.id,row]));
    return response({ enabled: true, reviews: reviews.data, notifications: notifications.data, unallocated: unallocated.map(row=>({...row,...attempts.get(row.id)})) });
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
    if (body.account_id !== undefined) {
      if(typeof body.account_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.account_id)) return response({error:"Select the correct athlete."},400);
      const {error}=await auth.admin.rpc("allocate_unmatched_season_checkout",{p_id:body.id,p_account_id:body.account_id,p_actor:auth.user.id});
      if(error) return response({error:"Unable to allocate. Verify the payment status and available balance; no credit was changed."},409);
      return response({success:true});
    }
    const { error } = await auth.admin.from("season_payment_attempts").update({ state: "RESOLVED" }).eq("id", body.id).eq("state","REVIEW");
    if (error) throw error;
    return response({ success: true });
  } catch { return response({ error: "Unable to update review." }, 503); }
}
