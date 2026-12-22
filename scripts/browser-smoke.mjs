import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createFamilyFixture } from "./family-fixture.mjs";
import { familyRegression } from "./family-regression.mjs";
import { PGlite } from "@electric-sql/pglite";
const origin = "http://127.0.0.1:4470",
  provider = "http://127.0.0.1:4481";
const owner = "11111111-1111-4111-8111-111111111111",
  admin = "11111111-1111-4111-8111-111111111112",
  parent = "11111111-1111-4111-8111-111111111113",
  registration = "22222222-2222-4222-8222-222222222222",
  team = "33333333-3333-4333-8333-333333333333";
const seasonOnly = process.env.DMV_SEASON_ONLY === "1";
const seasonSessions=new Map(), seasonEmails=[];
const family = createFamilyFixture();
let familyMode = false;
const roles = { [owner]: "OWNER", [admin]: "ADMIN", [parent]: "PARENT" };
const registrations = [
  {
    id: registration,
    tryout_id: "DMV-FIXTURE-001",
    athlete_first_name: "Sam",
    athlete_last_name: "Example",
    age_group: "12U",
    date_of_birth: "2014-01-01",
    parent_guardian_name: "Fixture Parent",
    parent_email: "fixture@example.invalid",
    linked_family_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    linked_athlete_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    school: "Fixture School",
    primary_position: "Quarterback",
    status: "REGISTERED",
    submitted_at: new Date().toISOString(),
    headshot_path: "fixture.png",
  },
];
const teams = [
  {
    id: team,
    name: "Fixture 12U",
    season: "2027",
    age_group: "12U",
    active: true,
  },
];
const assignments = [
  {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    tryout_submission_id: registration,
    team_id: team,
    roster_status: "OFFERED",
    accepted_at: null,
  },
];
const members = [];
const decisionEmails = [];
const db = new PGlite();
await db.exec(
  `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create table public.tryout_submissions(id uuid primary key);create table public.teams(id uuid primary key);insert into auth.users values('${owner}'),('${admin}'),('${parent}');insert into tryout_submissions values('${registration}');insert into teams values('${team}');`,
);
await db.exec(
  fs.readFileSync("supabase/migrations/20261021_team_fee_ledger.sql", "utf8"),
);
await db.exec(
  fs.readFileSync("supabase/migrations/20261014_tryout_payments.sql", "utf8"),
);
await db.exec(fs.readFileSync("supabase/migrations/20261021_stripe_checkout.sql", "utf8"));
if(seasonOnly){
  await db.exec("alter table tryout_submissions add column athlete_first_name text,add column athlete_last_name text,add column parent_email text;alter table teams add column name text");
  await db.query("update tryout_submissions set athlete_first_name='Sam',athlete_last_name='Example',parent_email='fixture@example.invalid' where id=$1",[registration]);
  await db.query("update teams set name='Fixture 12U' where id=$1",[team]);
  await db.exec(fs.readFileSync("supabase/migrations/20261221140000_season_payment_preview.sql","utf8"));
  await db.exec(fs.readFileSync("supabase/migrations/20261221210000_season_unmatched_checkout.sql","utf8"));
  await db.query("insert into team_fee_settings(id,default_fee_cents,updated_by) values('default',75000,$1)",[owner]);
  await db.query("insert into team_fee_accounts(registration_id,team_id,season,fee_cents,created_by) values($1,$2,'2027',75000,$3)",[registration,team,owner]);
}
let uploads = 0,
  removed = 0,
  idCount = 0;
const databaseErrors = [];
function userFrom(req) {
  try {
    return JSON.parse(
      Buffer.from(
        (req.headers.authorization || "").replace("Bearer ", "").split(".")[1],
        "base64url",
      ),
    ).sub;
  } catch {
    return null;
  }
}
const fixture = createServer(async (req, res) => {
  const url = new URL(req.url, provider);
  const send = (code, data) => {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  let raw = "";
  for await (const chunk of req) raw += chunk;
  let body;
  try {
    body = JSON.parse(raw || "null");
  } catch {
    body = raw;
  }
  try {
    const fixtureUser = (id) => ({
      id, email: family.email, email_confirmed_at: "2026-01-01T00:00:00Z",
      aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {},
    });
    const session = () => ({
      access_token: token(parent), refresh_token: "fixture-refresh",
      expires_in: 3600, token_type: "bearer", user: fixtureUser(parent),
    });
    if(seasonOnly && url.pathname==="/fixture/email"){
      assert.equal(req.method,"POST");assert.deepEqual(body.to,["coach@example.invalid"]);assert.match(body.subject,/^\[TEST\]/);
      const key=req.headers["idempotency-key"];assert.ok(key);
      if(!seasonEmails.some(m=>m.key===key))seasonEmails.push({key,body});
      return send(200,{id:"fixture-email-"+key});
    }
    if(seasonOnly && url.pathname.startsWith("/v1/")){
      if(url.pathname==="/v1/account")return send(200,{id:"acct_fixture",object:"account"});
      if(url.pathname==="/v1/checkout/sessions" && req.method==="POST"){
        const form=new URLSearchParams(raw), ref=form.get("client_reference_id");
        assert.ok(ref);const id="cs_test_"+ref;
        const record={id,object:"checkout.session",url:"https://checkout.stripe.com/c/pay/"+id,
          amount_total:Number(form.get("line_items[0][price_data][unit_amount]")),currency:"usd",mode:"payment",
          client_reference_id:ref,metadata:{fee_checkout_id:form.get("metadata[fee_checkout_id]"),fee_account_id:form.get("metadata[fee_account_id]")},
          status:"open",payment_status:"unpaid",livemode:false,payment_intent:"pi_"+ref};
        assert.equal(record.metadata.fee_checkout_id,ref);seasonSessions.set(id,record);return send(200,record);
      }
      if(url.pathname.startsWith("/v1/checkout/sessions/"))return send(200,seasonSessions.get(url.pathname.split("/").at(-1)));
      if(url.pathname.startsWith("/v1/payment_intents/"))return send(200,{id:url.pathname.split("/").at(-1),object:"payment_intent",status:"succeeded",latest_charge:{disputed:false}});
      if(["/v1/checkout/sessions","/v1/payment_intents","/v1/refunds"].includes(url.pathname))return send(200,{object:"list",data:[],has_more:false,url:url.pathname});
      throw new Error("Unexpected synthetic Stripe route "+url.pathname);
    }
    if (familyMode) {
      if (url.pathname === "/fixture/email" && req.method === "POST") {
        const token = new URL(body.text.match(/https:\/\/[^\s]+/)[0]).searchParams.get("token");
        return send(family.deliver(body.to[0], token), {});
      }
      if (url.pathname === "/auth/v1/admin/generate_link" && req.method === "POST" && body.email === family.email)
        return send(200, { hashed_token: family.generate(body.email), ...fixtureUser(parent) });
      if (url.pathname === "/auth/v1/verify" && req.method === "POST")
        return family.verify(body.token_hash) ? send(200, session()) : send(403, { message: "Expired token" });
      if (url.pathname === "/auth/v1/token" && req.method === "POST")
        return family.login(body.email, body.password) ? send(200, session()) : send(400, { message: "Invalid login" });
      if (url.pathname === "/auth/v1/logout" && req.method === "POST") return send(200, {});
      if (url.pathname === "/auth/v1/user" && req.method === "PUT" && userFrom(req) === parent) {
        family.updatePassword(body.password);
        return send(200, fixtureUser(parent));
      }
      if (url.pathname === "/rest/v1/family_link_requests" && req.method === "POST")
        return family.reserve(body.email, body.bucket) ? send(201, null) : send(409, { code: "23505" });
      if (url.pathname === "/rest/v1/family_link_requests" && req.method === "DELETE") {
        family.release(url.searchParams.get("email").slice(3), Number(url.searchParams.get("bucket").slice(3)));
        return send(200, null);
      }
      if (url.pathname === "/rest/v1/rpc/save_family_uniform" && req.method === "POST")
        return family.saveUniform(body.p_id, body.p_choices, body.p_size)
          ? send(200, null) : send(400, { code: "P0001", message: "Invalid uniform" });
    }
    if(req.method==="GET" && url.pathname==="/storage/v1/object/sign/tryout-headshots/fixture.png" && url.searchParams.get("token")==="fixture-headshot"){
      res.writeHead(200,{"Content-Type":"image/png"});return res.end(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlGkAAAAASUVORK5CYII=","base64"));
    }
    if (url.pathname === "/auth/v1/user") {
      const id = userFrom(req);
      return roles[id]
        ? send(200, {
            ...fixtureUser(id),
            id,
            email: "fixture@example.invalid",
            aud: "authenticated",
            role: "authenticated",
            app_metadata: {},
            user_metadata: {},
          })
        : send(401, { message: "Not authenticated" });
    }
    if (url.pathname === "/rest/v1/profiles") {
      if (req.headers.apikey === "fixture-service" && !url.searchParams.has("id"))
        return send(200, [{ id: owner, first_name: "Fixture", last_name: "Owner" }]);
      const id =
        url.searchParams.get("id")?.replace("eq.", "") || userFrom(req);
      if (req.method !== "GET") throw new Error("Unexpected profile write");
      return send(200, {
        id,
        role: roles[id],
        first_name: "Fixture",
        last_name: "Owner",
      });
    }
    if (req.headers.apikey !== "fixture-service")
      return send(403, { message: "Service access required" });
    if (url.pathname === "/auth/v1/admin/users")
      return send(200, {
        users: [{ id: owner, email: "fixture@example.invalid" }],
        aud: "authenticated",
      });
    if (url.pathname.startsWith("/storage/")) {
      if (req.method === "POST" && url.pathname === "/storage/v1/object/sign/tryout-headshots") {
        return send(200, body.paths.map(path => ({
          path, signedURL: "/object/sign/tryout-headshots/fixture.png?token=fixture-headshot",
        })));
      }
      if(req.method==="POST" && url.pathname.includes("/object/sign/"))return send(200,{signedURL:"/object/sign/tryout-headshots/fixture.png?token=fixture-headshot"});
      if (req.method === "POST") uploads++;
      if (req.method === "DELETE") removed++;
      return send(200, { Key: "fixture", signedURL: "/object/signed/fixture" });
    }
    if (url.pathname === "/rest/v1/rpc/generate_public_tryout_id")
      return send(200, `DMV-FIXTURE-${++idCount}`);
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const name = url.pathname.split("/").at(-1);
      let result;
      if(seasonOnly && name==="register_season_payment_attempt"){
        return send(200,(await db.query("select register_season_payment_attempt($1,$2,$3,$4,$5) as state",[body.p_id,body.p_name,body.p_email,body.p_age_group,body.p_amount_cents])).rows[0].state);
      }else if(seasonOnly && name==="reserve_team_fee_checkout"){
        await db.query("select reserve_team_fee_checkout($1,$2,$3,$4)",[body.p_id,body.p_account_id,body.p_amount_cents,body.p_created_by]);return send(200,null);
      }else if(seasonOnly && name==="reserve_unmatched_season_checkout"){
        await db.query("select reserve_unmatched_season_checkout($1)",[body.p_id]);return send(200,null);
      }else if(seasonOnly && name==="allocate_unmatched_season_checkout"){
        await db.query("select allocate_unmatched_season_checkout($1,$2,$3)",[body.p_id,body.p_account_id,body.p_actor]);return send(200,null);
      }else if(seasonOnly && name==="sync_unmatched_season_checkout"){
        await db.query("select sync_unmatched_season_checkout($1,$2,$3,$4,$5,$6)",[body.p_id,body.p_session_id,body.p_intent_id,body.p_paid,body.p_refunded_cents,body.p_status]);return send(200,null);
      }else if(seasonOnly && name==="sync_team_fee_checkout"){
        await db.query("select sync_team_fee_checkout($1,$2,$3,$4,$5,$6)",[body.p_id,body.p_session_id,body.p_intent_id,body.p_paid,body.p_refunded_cents,body.p_status]);return send(200,null);
      }else if(seasonOnly && name==="claim_season_payment_notification"){
        return send(200,(await db.query("select claim_season_payment_notification($1) as ok",[body.p_id])).rows[0].ok);
      }else if (name === "record_team_fee_transaction")
        result = await db.query(
          "select record_team_fee_transaction($1,$2,$3,$4,$5,$6,$7,$8,$9) as id",
          [
            body.p_account_id,
            body.p_request_id,
            body.p_kind,
            body.p_amount_cents,
            body.p_method,
            body.p_reference,
            body.p_note,
            body.p_paid_on,
            body.p_recorded_by,
          ],
        );
      else if (name === "adjust_team_fee_account")
        result = await db.query(
          "select adjust_team_fee_account($1,$2,$3,$4,$5,$6,$7,$8) as id",
          [
            body.p_account_id,
            body.p_request_id,
            body.p_fee_cents,
            body.p_discount_cents,
            body.p_discount_note,
            body.p_due_date,
            body.p_reason,
            body.p_recorded_by,
          ],
        );
      else throw new Error("Unexpected RPC");
      return send(200, result.rows[0].id);
    }
    const table = url.pathname.replace("/rest/v1/", "");
    if (table === "family_info_intakes" && req.method === "GET" && familyMode) return send(200, []);
    if (table === "family_jersey_choices" || table === "family_registration_confirmations") {
      const records = table === "family_jersey_choices" ? family.jerseys : family.confirmations;
      if (familyMode && req.method === "POST" && table === "family_registration_confirmations") {
        records.set(body.registration_id, body);
        return send(201, null);
      }
      const filter = url.searchParams.get("registration_id");
      const ids = filter?.startsWith("in.(") ? new Set(filter.slice(4, -1).split(",")) : null;
      if (req.method === "GET") return send(200, [...records.values()].filter(row => !ids || ids.has(row.registration_id)));
    }
    const single = (req.headers.accept || "").includes("vnd.pgrst.object");
    if (["roster_assignments", "family_members"].includes(table)) {
      const rows = table === "roster_assignments" ? assignments : members;
      if (familyMode && table === "roster_assignments" && url.searchParams.has("teams.season")) {
        return send(200, family.registrations.map(row => ({
          tryout_submission_id: row.id, teams: { name: "Fixture 12U", season: "2027" },
        })));
      }
      let found = rows;
      for (const [key, value] of url.searchParams)
        if (value.startsWith("eq."))
          found = found.filter((row) => String(row[key]) === value.slice(3));
      if (req.method === "PATCH") {
        for (const row of found) Object.assign(row, body);
        return send(200, null);
      }
      if (req.method === "POST") {
        const existing = url.searchParams.has("on_conflict")
          ? rows.find(row => row.tryout_submission_id === body.tryout_submission_id && row.team_id === body.team_id)
          : null;
        if (existing) Object.assign(existing, body);
        else rows.push({ id: crypto.randomUUID(), ...body });
        return send(201, null);
      }
      return send(200, single ? found[0] || null : found);
    }
    if (["tryout_submissions", "teams"].includes(table)) {
      const rows = table === "teams" ? teams : registrations;
      if(table==="tryout_submissions" && url.searchParams.get("select")?.includes("headshot_url"))return send(400,{code:"42703",message:"headshot_url is not a database column"});
      if (req.method === "POST") {
        if (
          registrations.some(
            (r) =>
              r.athlete_first_name === body.athlete_first_name &&
              r.athlete_last_name === body.athlete_last_name &&
              r.date_of_birth === body.date_of_birth &&
              r.parent_email === body.parent_email,
          )
        )
          return send(409, { code: "23505" });
        const id = crypto.randomUUID();
        await db.query("insert into tryout_submissions(id)values($1)", [id]);
        registrations.push({
          ...body,
          id,
          status: "REGISTERED",
          submitted_at: new Date().toISOString(),
        });
        return send(201, null);
      }
      const idFilter=url.searchParams.get("id");
      const id=idFilter?.startsWith("eq.")?idFilter.slice(3):undefined;
      if (req.method === "PATCH") {
        Object.assign(
          rows.find((r) => r.id === id),
          body,
        );
        return send(200, null);
      }
      let result = id ? rows.filter((r) => r.id === id) : rows;
      if(idFilter?.startsWith("in.(")){const ids=new Set(idFilter.slice(4,-1).split(","));result=result.filter(r=>ids.has(r.id));}
      if (idFilter?.startsWith("neq.")) result = result.filter(row => row.id !== idFilter.slice(4));
      const dateFilter = url.searchParams.get("date_of_birth");
      if (dateFilter?.startsWith("eq.")) result = result.filter(row => row.date_of_birth === dateFilter.slice(3));
      const birthday = url.searchParams.get("or")?.match(/date_of_birth\.eq\.(\d{4}-\d{2}-\d{2})/);
      if (birthday) result = result.filter(row => row.date_of_birth === birthday[1] || row.date_of_birth == null);
      if (url.searchParams.get("limit") === "1") result = result.slice(0, 1);
      return send(200, single ? result[0] || null : result);
    }
    if (table === "families" || table === "athletes") {
      if (req.method === "HEAD") { res.writeHead(200, {"Content-Range":"*/0"}); return res.end(); }
      return send(200, []);
    }
    if (table === "team_coaches") return send(200, []);
    if (table === "tryout_attendance" && req.method === "GET") return send(200, []);
    if (table === "coach_tryout_evaluations" && req.method === "GET") return send(200, []);
    if (table === "foundation_contributions") return send(200, single ? null : []);
    if (table === "tryout_decision_emails") {
      let rows = decisionEmails;
      for (const [key,value] of url.searchParams)
        if (value.startsWith("eq.")) rows = rows.filter(row => String(row[key]) === value.slice(3));
      if(req.method === "GET") return send(200, single ? rows[0] || null : rows);
      if(req.method === "POST") {
        const existing=decisionEmails.find(r=>r.submission_id===body.submission_id && r.decision===body.decision);
        if(!existing) decisionEmails.push({id:crypto.randomUUID(),...body,state:"pending",created_at:new Date().toISOString()});
        return send(201, single ? existing || decisionEmails.at(-1) : null);
      }
      if(req.method === "PATCH") {
        for(const row of rows) Object.assign(row,body);
        return send(200, single ? rows[0] || null : null);
      }
    }
    const allowed = [
      ...(seasonOnly?["season_payment_attempts","season_payment_notifications"]:[]),
      "team_fee_accounts",
      "team_fee_transactions",
      "team_fee_settings",
      "team_fee_adjustments",
      "team_fee_checkouts",
      "tryout_payments",
    ];
    if (!allowed.includes(table)) throw new Error("Unexpected table " + table);
    if (req.method === "GET") {
      let rows = (await db.query(`select * from ${table}`)).rows;
      for (const [key, value] of url.searchParams)
        if (value.startsWith("eq."))
          rows = rows.filter((row) => String(row[key]) === value.slice(3));
      return send(200, single ? rows[0] || null : rows);
    }
    if(seasonOnly && req.method==="PATCH"){
      const columns={team_fee_checkouts:["session_id","checkout_url"],season_payment_attempts:["state","account_id"],season_payment_notifications:["state","provider_id","lease_until"]}[table];
      assert.ok(columns);const keys=Object.keys(body);assert.ok(keys.every(key=>columns.includes(key)));
      const id=url.searchParams.get("id");assert.ok(id?.startsWith("eq."));
      await db.query("update "+table+" set "+keys.map((key,i)=>key+"=$"+(i+1)).join(",")+" where id=$"+(keys.length+1),[...Object.values(body),id.slice(3)]);return send(200,null);
    }
    const fields = {
      team_fee_accounts: [
        "registration_id",
        "team_id",
        "season",
        "fee_cents",
        "discount_cents",
        "discount_note",
        "due_date",
        "created_by",
      ],
      team_fee_settings: [
        "id",
        "default_fee_cents",
        "updated_by",
        "updated_at",
      ],
      tryout_payments: [
        "registration_id",
        "status",
        "amount_cents",
        "payment_note",
        "verified_at",
        "verified_by",
        "updated_at",
      ],
    }[table];
    if (!fields) throw new Error("Unexpected table write");
    const conflict =
      table === "team_fee_settings"
        ? " on conflict(id) do update set default_fee_cents=excluded.default_fee_cents,updated_by=excluded.updated_by,updated_at=excluded.updated_at"
        : table === "tryout_payments"
          ? " on conflict(registration_id) do update set status=excluded.status,payment_note=excluded.payment_note,verified_at=excluded.verified_at,verified_by=excluded.verified_by,updated_at=excluded.updated_at"
          : "";
    await db.query(
      `insert into ${table}(${fields.join(",")})values(${fields.map((_, i) => "$" + (i + 1)).join(",")})${conflict}`,
      fields.map((f) => body[f]),
    );
    return send(201, null);
  } catch (error) {
    if (!error.code) databaseErrors.push(error.message);
    send(400, { code: error.code || "FIXTURE_ERROR", message: error.message });
  }
});
await new Promise((resolve) => fixture.listen(4481, "127.0.0.1", resolve));
const env = {
  PATH: process.env.PATH,
  HOME: os.tmpdir(),
  CI: "1",
  NODE_OPTIONS: "--import=" + path.resolve("scripts/local-network-guard.mjs"),
  RESEND_API_KEY: "fixture-email",
  NEXT_PUBLIC_SUPABASE_URL: provider,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture-public",
  SUPABASE_SECRET_KEY: "fixture-service",
  NEXT_TELEMETRY_DISABLED: "1",
  STRIPE_SECRET_KEY: "",
  STRIPE_WEBHOOK_SECRET: "",
  DMV_ATTACK_DECISION_EMAILS_ENABLED: "false",
};
if(seasonOnly)Object.assign(env,{
  DMV_SEASON_OFFLINE:"1", VERCEL_ENV:"preview", DMV_SEASON_PAYMENT_PREVIEW:"true",
  DMV_SEASON_TEST_DATABASE_URL:provider, STRIPE_SECRET_KEY:"sk_"+"test_fixture_only", STRIPE_WEBHOOK_SECRET:"whsec_fixture",
  DMV_SEASON_PAYMENT_NOTIFICATIONS_ENABLED:"true", DMV_SEASON_PAYMENT_TEST_EMAIL:"coach@example.invalid",
  DMV_ATTACK_EMAIL_FROM:"fixture@example.invalid"
});
let server, browser;
let logs = "";
let ready = false;
let responding = false;
async function run(command, args) {
  const p = spawn(command, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (d) => (logs += d));
  p.stderr.on("data", (d) => (logs += d));
  const code = await new Promise((resolve) => p.on("exit", resolve));
  if (code !== 0) throw new Error(logs);
}
function token(id) {
  const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: id, exp: 4102444800, aud: "authenticated", role: "authenticated" })}.fixture-signature`;
}
async function identity(context, id) {
  await context.addCookies([
    {
      name: "sb-127-auth-token",
      value:
        "base64-" +
        Buffer.from(
          JSON.stringify({
            access_token: token(id),
            refresh_token: "fixture-refresh",
            expires_at: 4102444800,
            token_type: "bearer",
            user: { id },
          }),
        ).toString("base64url"),
      url: origin,
    },
  ]);
}
try {
  for (const name of fs.readdirSync(".")) {
    if (name === ".env" || name.startsWith(".env.")) {
      throw new Error("Use a clean checkout without local dotenv files for synthetic smoke tests.");
    }
  }
  await run(process.execPath, ["node_modules/next/dist/bin/next", "build"]);
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "4470",
    ],
    { env, stdio: ["ignore", "pipe", "pipe"] },
  );
  server.stdout.on("data", (d) => {
    logs += d;
    if (d.toString().includes("Ready")) ready = true;
  });
  server.stderr.on("data", (d) => (logs += d));
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(logs);
    try {
      if (ready && (await fetch(origin, { signal: AbortSignal.timeout(2000) })).ok) {
        responding = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!responding) throw new Error("Owned test server did not respond");
  if (process.env.DMV_API_ONLY === "1") {
    const sessionCookie = (id) => "sb-127-auth-token=base64-" + Buffer.from(JSON.stringify({access_token:token(id),refresh_token:"fixture-refresh",expires_at:4102444800,token_type:"bearer",user:{id}})).toString("base64url");
    for (const [id, expected] of [[null,401],[parent,403],[admin,200],[owner,200]]) {
      const response = await fetch(origin+"/api/admin/command-center", {headers:id?{Cookie:sessionCookie(id)}:{}});
      assert.equal(response.status,expected,await response.text().then(text=>text.slice(0,300)));
    }
    const response = await fetch(origin+"/api/admin/command-center", {headers:{Cookie:sessionCookie(owner)}});
    assert.match(response.headers.get("cache-control"),/no-store/);
    const summary=await response.json();
    assert.deepEqual(summary.problems,[]);
    assert.equal(summary.registrations.length,1);
    assert.equal(summary.registrations[0].id,registration);
    assert.equal(summary.registrations[0].has_headshot,true);
    assert.equal("headshot_path" in summary.registrations[0],false);
    assert.equal(summary.teams.length,1);
    assert.deepEqual(summary.teams[0].coaches,[]);
    assert.equal(summary.family_count,0);
    assert.equal(summary.athlete_count,0);
    assert.equal(summary.assignments[0].roster_status,"OFFERED");
    const adminPage=await fetch(origin+"/admin",{headers:{Cookie:sessionCookie(owner)}});
    assert.equal(adminPage.status,200);
    assert.match(await adminPage.text(),/Command Center/);
    assert.deepEqual(databaseErrors,[]);
    console.log("COMMAND CENTER API PASS: anonymous/parent denial, staff/owner access, private no-store reads, original registration IDs, headshot-path minimization, team/coach reads, accurate empty counts and authenticated admin render. No live writes.");
  } else {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ["--no-sandbox"],
  });
  const localContext = async (options) => {
    const context = await browser.newContext({ ...options, serviceWorkers: "block" });
    await context.route("**/*", (route) => {
      const target = new URL(route.request().url()).origin;
      return target === origin || target === provider ? route.continue() : route.fulfill({ status: 204 });
    });
    return context;
  };
  const runFamilySuite = async () => {
    familyMode = true;
    registrations.splice(0, registrations.length, ...family.registrations.map(row => ({
      ...row, age_group: "12U", status: "ACCEPTED", submitted_at: new Date().toISOString(),
    })));
    assignments.splice(0, assignments.length, ...family.registrations.map(row => ({
      id: crypto.randomUUID(), team_id: team, tryout_submission_id: row.id,
      roster_status: "ACCEPTED", accepted_at: new Date().toISOString(),
    })));
    await familyRegression({ browser, origin, identity, owner, admin, fixture: family });
    for (const [id, expected] of [[null, 307], [parent, 307], [admin, 200], [owner, 200]]) {
      const context = await localContext();
      try {
        if (id) await identity(context, id);
        const response = await context.request.get(origin + "/admin/operations", { maxRedirects: 0 });
        assert.equal(response.status(), expected);
        if (expected === 200) assert.match(await response.text(), /Site operations/);
      } finally { await context.close(); }
    }
    console.log("FAMILY AND OPERATIONS PASS: setup, retry, password, sibling isolation, jersey persistence and staff access.");
  };
  if(seasonOnly){
    const guestContext=await localContext({viewport:{width:390,height:844}});
    const guest=await guestContext.newPage();
    // A fake Checkout page cannot navigate to Stripe; all browser traffic is loopback or intercepted.
    await guest.route("https://checkout.stripe.com/**", route=>route.fulfill({status:200,contentType:"text/html",body:"<h1>Synthetic checkout only</h1>"}));
    const ownerContext=await localContext({viewport:{width:390,height:844}});
    await identity(ownerContext,owner);const portal=await ownerContext.newPage();
    for(const id of [null,admin,parent]){
      const ctx=await localContext();if(id)await identity(ctx,id);
      assert.equal((await ctx.request.get(origin+"/api/admin/finance")).status(),403);
      assert.equal((await ctx.request.get(origin+"/api/admin/finance/season-review")).status(),403);
      await ctx.close();
    }
    const ledger=async(paid)=>{
      const response=await ownerContext.request.get(origin+"/api/admin/finance");
      assert.equal(response.status(),200,await response.text());
      const value=await response.json();
      assert.equal(value.accounts[0].paid_cents,paid);assert.equal(value.accounts[0].balance_cents,75000-paid);
      await portal.goto(origin+"/admin/payments");
      const article=portal.locator("article").filter({hasText:"Sam Example"});
      await article.waitFor();
      const amount=(cents)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100);
      assert.equal(await article.getByText("Paid",{exact:true}).locator("..").locator("strong").innerText(),amount(paid));
      assert.equal(await article.getByText("Owes",{exact:true}).locator("..").locator("strong").innerText(),amount(75000-paid));
      assert.ok(await portal.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    };
    const webhook=async(session)=>{
      const event={id:"evt_"+crypto.randomUUID(),object:"event",type:"checkout.session.completed",livemode:false,data:{object:session}};
      const raw=JSON.stringify(event), t=Math.floor(Date.now()/1000);
      const signature=createHmac("sha256","whsec_fixture").update(t+"."+raw).digest("hex");
      const response=await guestContext.request.post(origin+"/api/stripe/webhook",{headers:{"Content-Type":"application/json","stripe-signature":"t="+t+",v1="+signature},data:raw});
      assert.equal(response.status(),200,await response.text());
    };
    await guest.goto(origin+"/payments?utm_source=chatgpt.com");
    assert.equal(new URL(guest.url()).pathname,"/payments");
    assert.equal(new URL(guest.url()).search,"");
    await guest.getByRole("heading",{name:"Season payments"}).waitFor();
    let paid=0;
    for(const [label,custom,cents] of [["$250 — installment",null,25000],["$375 — half of season fee",null,37500],["Custom amount","125",12500]]){
      await guest.goto(origin+"/payments");
      await guest.getByLabel("Athlete’s full name").fill("Sam Example");
      await guest.getByLabel("Parent / guardian email").fill("fixture@example.invalid");
      await guest.getByLabel("Age group").selectOption("12U/13U");
      await guest.getByRole("radio",{name:label,exact:true}).check();
      if(custom)await guest.getByLabel("Amount ($)",{exact:true}).fill(custom);
      await guest.getByRole("button",{name:"Continue to secure payment"}).click();
      await guest.getByRole("heading",{name:"Synthetic checkout only"}).waitFor();
      const session=[...seasonSessions.values()].at(-1);assert.equal(session.amount_total,cents);
      const before=seasonEmails.length;
      await ledger(paid);
      session.payment_status="paid";session.status="complete";
      await webhook(session);await webhook(session);
      paid+=cents;await ledger(paid);
      assert.equal(seasonEmails.length,before+2);
      const review=await ownerContext.request.get(origin+"/api/admin/finance/season-review");
      const notices=(await review.json()).notifications;
      assert.equal(notices.length,seasonEmails.length);assert.ok(notices.every(n=>n.state==="SENT"));
      await portal.getByRole("heading",{name:"Recent automatic payment emails"}).waitFor();
    }
    // A second fixture athlete verifies the full payment through Checkout and the owner ledger.
    const fullId=crypto.randomUUID(), fullEmail="full@example.invalid";
    registrations.push({...registrations[0],id:fullId,tryout_id:"DMV-FIXTURE-FULL",athlete_first_name:"Full",athlete_last_name:"Example",parent_email:fullEmail});
    await db.query("insert into tryout_submissions(id,athlete_first_name,athlete_last_name,parent_email) values($1,'Full','Example',$2)",[fullId,fullEmail]);
    await db.query("insert into team_fee_accounts(registration_id,team_id,season,fee_cents,created_by) values($1,$2,'2027',75000,$3)",[fullId,team,owner]);
    await guest.goto(origin+"/payments");
    await guest.getByLabel("Athlete’s full name").fill("Full Example");
    await guest.getByLabel("Parent / guardian email").fill(fullEmail);
    await guest.getByLabel("Age group").selectOption("12U/13U");
    await guest.getByRole("radio",{name:"$750 — full season fee",exact:true}).check();
    assert.ok(await guest.getByText("$750.00",{exact:true}).isVisible());
    await guest.getByRole("button",{name:"Continue to secure payment"}).click();
    await guest.getByRole("heading",{name:"Synthetic checkout only"}).waitFor();
    const fullSession=[...seasonSessions.values()].at(-1);assert.equal(fullSession.amount_total,75000);
    const countBefore=seasonEmails.length;fullSession.payment_status="paid";fullSession.status="complete";
    await webhook(fullSession);await webhook(fullSession);
    assert.equal(seasonEmails.length,countBefore+2);
    const fullFinance=await (await ownerContext.request.get(origin+"/api/admin/finance")).json();
    const fullAccount=fullFinance.accounts.find(a=>a.registration_id===fullId);
    assert.equal(fullAccount.paid_cents,75000);assert.equal(fullAccount.balance_cents,0);
    await portal.goto(origin+"/admin/payments");
    const fullArticle=portal.locator("article").filter({hasText:"Full Example"});
    await fullArticle.waitFor();
    assert.equal(await fullArticle.getByText("Paid",{exact:true}).locator("..").locator("strong").innerText(),"$750.00");
    assert.equal(await fullArticle.getByText("Owes",{exact:true}).locator("..").locator("strong").innerText(),"$0.00");
    // A mismatched registration reaches Stripe, then becomes a paid-but-unallocated item.
    const reviewId=crypto.randomUUID(), reviewAccount=crypto.randomUUID();
    registrations.push({...registrations[0],id:reviewId,tryout_id:"DMV-FIXTURE-REVIEW",athlete_first_name:"Unknown",athlete_last_name:"Example",parent_email:"original@example.invalid"});
    await db.query("insert into tryout_submissions(id,athlete_first_name,athlete_last_name,parent_email) values($1,'Unknown','Example','original@example.invalid')",[reviewId]);
    await db.query("insert into team_fee_accounts(id,registration_id,team_id,season,fee_cents,created_by) values($1,$2,$3,'2027',75000,$4)",[reviewAccount,reviewId,team,owner]);
    const beforeReview=seasonSessions.size, beforeNotices=seasonEmails.length;
    await guest.goto(origin+"/payments");
    await guest.getByLabel("Athlete’s full name").fill("Unknown Example");
    await guest.getByLabel("Parent / guardian email").fill("unknown@example.invalid");
    await guest.getByLabel("Age group").selectOption("15U");
    await guest.getByRole("button",{name:"Continue to secure payment"}).click();
    await guest.getByRole("heading",{name:"Synthetic checkout only"}).waitFor();
    assert.equal(seasonSessions.size,beforeReview+1);assert.equal(seasonEmails.length,beforeNotices);
    const pendingSession=[...seasonSessions.values()].at(-1);assert.equal(pendingSession.metadata.fee_account_id,"unmatched");
    pendingSession.payment_status="paid";pendingSession.status="complete";
    await webhook(pendingSession);await webhook(pendingSession);
    assert.equal(seasonEmails.length,beforeNotices+2);
    assert.equal((await db.query("select count(*)::int n from team_fee_transactions where account_id=$1",[reviewAccount])).rows[0].n,0);
    await portal.goto(origin+"/admin/payments");
    await portal.getByLabel("Assign account for unknown example",{exact:true}).waitFor();
    await portal.getByLabel("Assign account for unknown example").selectOption(reviewAccount);
    portal.once("dialog",dialog=>dialog.accept());
    await portal.getByRole("button",{name:"Assign payment"}).click();
    await portal.getByRole("heading",{name:"Confirmed payments awaiting roster match (0)"}).waitFor();
    await webhook(pendingSession);
    assert.equal((await db.query("select count(*)::int n from team_fee_transactions where account_id=$1",[reviewAccount])).rows[0].n,1);
    assert.equal(seasonEmails.length,beforeNotices+2);
    assert.deepEqual(databaseErrors,[]);
    console.log("SEASON PORTAL PASS: public selectors, synthetic checkout, signed webhook, actual SQL, owner-only ledger, balance rendering, duplicate suppression and fake notifications. No real provider calls.");
    await guestContext.close();await ownerContext.close();
  } else if (process.env.DMV_FAMILY_ONLY === "1") {
    await runFamilySuite();
    assert.deepEqual(databaseErrors, []);
  } else {
  const anonymous = await localContext();
  const guest = await anonymous.newPage();
  const pageErrors = [];
  guest.on("response", (response) => {
    if (response.url().includes("/api/tryouts/register"))
      console.log("REGISTRATION RESPONSE", response.status());
  });
  guest.on("pageerror", (e) => pageErrors.push(e.message));
  assert.equal(
    (await guest.request.get(origin + "/api/admin/finance")).status(),
    403,
  );
  assert.equal((await guest.request.get(origin + "/api/admin/command-center")).status(), 401);
  assert.equal((await (await guest.request.get(origin+"/api/status")).json()).service,"DMV Attack");
  // New athlete invitation and family-update surfaces must deny anonymous access.
  assert.equal((await guest.request.get(origin + "/api/admin/direct-invites")).status(), 403);
  assert.equal((await guest.request.get(origin + "/api/admin/family-updates")).status(), 403);
  assert.equal((await guest.request.get(origin + "/api/admin/family-updates?age_group=18U")).status(), 403);
  assert.equal((await guest.request.post(origin + "/api/direct-invites/lookup", {
    data: { token: "invalid-invite-token" },
  })).status(), 404);
  assert.equal((await guest.request.get(origin + "/invite/success")).status(), 200);
  // Exercise the full reusable-invite age selector without consuming a real invite.
  const invitePreview = await anonymous.newPage();
  await invitePreview.route("**/api/direct-invites/lookup", async route => {
    await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({age_group:null,intended_athlete:null,general:true})});
  });
  await invitePreview.goto(origin + "/invite/" + "a".repeat(43));
  await invitePreview.getByRole("heading",{name:"Welcome To The Attack."}).waitFor();
  const divisionPicker=invitePreview.getByRole("combobox",{name:/Age Division/i});
  await divisionPicker.selectOption("18U");
  assert.equal(await divisionPicker.inputValue(),"18U");
  assert.equal(await invitePreview.locator('input[name="athlete-0:Athlete First Name"]').count(),1);
  assert.equal(await invitePreview.locator('input[name="Parent Email"]').count(),1);
  assert.equal(await invitePreview.locator('input[name="athlete-0:Athlete Headshot"]').count(),1);
  await invitePreview.getByRole("button",{name:/Add Another Child/i}).click();
  await invitePreview.getByRole("button",{name:/Add Another Child/i}).click();
  assert.equal(await invitePreview.locator('input[name$=":Athlete First Name"]').count(),3);
  assert.equal(await invitePreview.locator('input[name="Parent Email"]').count(),1);
  assert.equal(await invitePreview.locator('input[name$=":Athlete Headshot"]').count(),3);
  await invitePreview.locator('select[name="athlete-0:Tryout Division"]').selectOption("12U");
  await invitePreview.locator('select[name="athlete-1:Tryout Division"]').selectOption("12U");
  await invitePreview.locator('select[name="athlete-2:Tryout Division"]').selectOption("14U");
  assert.equal(await invitePreview.locator('select[name="athlete-2:Tryout Division"]').inputValue(),"14U");
  assert.equal(await invitePreview.getByRole("button",{name:"Register All 3 Athletes"}).count(),1);
  await invitePreview.close();


  assert.equal((await guest.request.get(origin + "/api/admin/finance/checkout")).status(), 403);
  assert.equal((await guest.request.get(origin + "/api/admin/finance/checkout/setup")).status(), 403);
  assert.equal((await guest.request.get(origin + "/api/admin/finance/stripe-status")).status(), 403);
  assert.equal((await guest.request.post(origin + "/api/stripe/webhook", { data: {} })).status(), 503);
  await guest.goto(origin + "/admin/tryouts");
  await guest.waitForURL("**/login");
  for (const id of [admin, parent]) {
    const context = await localContext();
    await identity(context, id);
    const response = await context.request.get(origin + "/api/admin/finance");
    assert.equal(response.status(), 403);
    assert.equal((await response.text()).includes("default_fee_cents"), false);
    assert.equal((await context.request.get(origin + "/api/admin/finance/stripe-status")).status(), 403);
    await context.close();
  }
  const context = await localContext({
    viewport: { width: 390, height: 844 },
  });
  await identity(context, owner);
  const seasonResponse = await context.request.get(origin + "/api/admin/command-center");
  assert.equal(seasonResponse.status(), 200, await seasonResponse.text());
  assert.match(seasonResponse.headers()["cache-control"], /no-store/);
  const season = await seasonResponse.json();
  assert.equal(season.registrations.length, 1);
  assert.equal(season.registrations[0].has_headshot, true);
  assert.equal("headshot_path" in season.registrations[0], false);
  assert.deepEqual(season.teams[0].coaches, []);
  const parentContext = await localContext();
  await identity(parentContext, parent);
  assert.equal((await parentContext.request.get(origin + "/api/admin/command-center")).status(), 403);
  await parentContext.close();
  const workspace = await context.newPage();
  await workspace.goto(origin + "/admin");
  await workspace.getByRole("heading", {name:"Command Center", exact:true}).waitFor();
  await workspace.getByText("1 matching registrations", {exact:true}).waitFor();
  assert.equal(await workspace.locator('a[href*="chatgpt"]').count(), 0);
  for (const width of [320, 390, 768, 1440]) {
    await workspace.setViewportSize({width,height:844});
    assert.equal(await workspace.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth), true, "command center overflow at "+width);
  }
  await workspace.goto(origin + "/admin/athletes");
  await workspace.getByRole("textbox", {name:"Search all athletes"}).fill("not-a-real-athlete");
  await workspace.getByText("No matching registrations. Clear the filters or refresh.").waitFor();
  await workspace.getByRole("textbox", {name:"Search all athletes"}).fill("DMV-FIXTURE-001");
  await workspace.getByRole("link", {name:"View headshot & registration"}).click();
  await workspace.waitForURL("**/admin/tryouts?registration="+registration);
  await workspace.getByText("Fixture School",{exact:true}).filter({ visible: true }).first().waitFor();
  await workspace.goto(origin+"/admin/teams?team="+team);
  await workspace.getByRole("heading",{name:/Teams.*Rosters/i}).waitFor();
  await workspace.close();
  console.log("COMMAND CENTER PASS: anonymous/parent denial, private no-store response, existing record identity, headshot-path minimization, live directory lookup/deep links and four responsive widths.");
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(e.message));
  let r = await context.request.get(origin + "/api/admin/finance");
  assert.equal(r.status(), 200, await r.text());
  assert.equal((await r.json()).default_fee_cents, null);
  const post = async (body) =>
    context.request.post(origin + "/api/admin/finance", {
      headers: { Origin: origin },
      data: body,
    });
  assert.equal(
    (
      await context.request.post(origin + "/api/admin/finance", {
        headers: { Origin: "https://other.invalid" },
        data: { action: "set_default_fee", fee: "1000" },
      })
    ).status(),
    403,
  );
  const savedDefault = await post({ action: "set_default_fee", fee: "1000" });
  assert.equal(savedDefault.status(), 200, await savedDefault.text());
  await page.goto(origin + "/admin/payments");
  const connection = page.getByRole("region", { name: "Stripe connection checks" });
  await connection.getByText("Stripe tracking database: Passed", { exact: true }).waitFor();
  await connection.getByText("Server payment key saved: Needs attention", { exact: true }).waitFor();
  const readiness = await context.request.get(origin + "/api/admin/finance/stripe-status");
  assert.equal(readiness.status(), 200);
  const diagnostics = await readiness.json();
  assert.equal(diagnostics.payment_delivery_verified, false);
  assert.equal(diagnostics.checks.credentials, false);
  assert.equal((await db.query("select count(*)::int n from team_fee_accounts")).rows[0].n, 0);
  assert.equal((await db.query("select count(*)::int n from team_fee_checkouts")).rows[0].n, 0);
  assert.equal((await db.query("select count(*)::int n from team_fee_transactions")).rows[0].n, 0);
  await page.getByText("Set up an athlete’s team fee", { exact: true }).click();
  await page.locator('[name="registration_id"]').selectOption(registration);
  await page.locator('[name="team_id"]').selectOption(team);
  await page
    .getByRole("button", { name: "Create fee account", exact: true })
    .click();
  await page.getByRole("status").filter({ hasText: "Saved" }).waitFor();
  assert.ok(
    (await page.locator("article").textContent()).includes("$1,000.00"),
  );
  await page
    .getByRole("button", { name: "Payments & history", exact: true })
    .click();
  const payment = page.getByRole("region", { name: "Record team payment" });
  await payment.getByText("Stripe checkout is not enabled.", { exact: false }).waitFor();
  assert.equal(await payment.getByRole("button", { name: "Create private payment link", exact: true }).isDisabled(), true);
  const stripeSetup = await context.request.get(origin + "/api/admin/finance/checkout/setup");
  assert.equal(stripeSetup.status(), 200);
  assert.ok((await stripeSetup.text()).includes("reserve_team_fee_checkout"));
  await payment.locator('[name="amount"]').fill("250");
  await payment.locator('[name="reference"]').fill("fixture-deposit-001");
  await payment.locator('[name="verified"]').check();
  await payment
    .getByRole("button", { name: "Record verified entry", exact: true })
    .click();
  await page.getByText("Payment · $250.00", { exact: true }).waitFor();
  let body = await (
    await context.request.get(origin + "/api/admin/finance")
  ).json();
  assert.equal(body.accounts[0].paid_cents, 25000);
  assert.equal(body.accounts[0].balance_cents, 100000 - 25000);
  // The fixture price is deliberately unrelated to private production pricing.
  const account = body.accounts[0].id;
  const reqId = crypto.randomUUID();
  const entry = {
    action: "record_transaction",
    account_id: account,
    request_id: reqId,
    kind: "PAYMENT",
    amount: "100",
    method: "VENMO",
    reference: "fixture-installment-002",
    note: "",
    paid_on: "2026-10-01",
    verified: true,
  };
  assert.equal((await post(entry)).status(), 200);
  assert.equal((await post(entry)).status(), 200);
  body = await (
    await context.request.get(origin + "/api/admin/finance")
  ).json();
  assert.equal(body.accounts[0].paid_cents, 35000);
  assert.equal(body.transactions.length, 2);
  assert.equal(
    (await post({ ...entry, request_id: crypto.randomUUID() })).status(),
    409,
  );
  assert.equal(
    (
      await post({
        ...entry,
        request_id: crypto.randomUUID(),
        kind: "REFUND",
        amount: "999",
        reference: "refund-over-limit",
      })
    ).status(),
    400,
  );
  assert.equal(
    (
      await post({
        action: "adjust_account",
        account_id: account,
        request_id: crypto.randomUUID(),
        fee: "1000",
        discount: "100",
        discount_note: "Approved scholarship",
        due_date: "",
        reason: "Owner approval",
      })
    ).status(),
    200,
  );
  body = await (
    await context.request.get(origin + "/api/admin/finance")
  ).json();
  assert.equal(body.accounts[0].balance_cents, 55000);
  assert.equal(body.adjustments.length, 1);
  await page.reload();
  await page.getByRole("button", { name: "Payments & history" }).waitFor();
  assert.ok((await page.locator("article").textContent()).includes("$550.00"));
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const [scroll, client] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    assert.ok(scroll <= client + 1, `Fee page overflow ${width}`);
  }
  await page.goto(origin + "/admin/tryouts");
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button", { name: "Show player cards" }).click();
  const acceptButton = page.getByRole("button", {name:"Accept Player & Email Parent"}).first();
  await acceptButton.waitFor();
  assert.equal(await page.getByRole("combobox", {name:"Team for Sam Example"}).first().inputValue(), team);
  const messages = [];
  const acceptDialog = async dialog => {messages.push(dialog.message()); await dialog.accept();};
  page.on("dialog", acceptDialog);
  const offerResponse = page.waitForResponse(response => response.url().endsWith("/api/admin/rosters/offer") && response.request().method() === "POST");
  const acceptedResponse = page.waitForResponse(response => response.url().endsWith("/api/admin/rosters/accept") && response.request().method() === "POST");
  void acceptedResponse.catch(() => {});
  await acceptButton.click();
  const offer = await offerResponse;
  assert.equal(offer.status(), 200, await offer.text());
  const accepted = await acceptedResponse;
  assert.equal(accepted.status(), 200, await accepted.text());
  await page.getByRole("button", {name:"Add to Selected Team", exact:true}).first().waitFor();
  page.off("dialog", acceptDialog);
  assert.equal(assignments[0].roster_status, "ACCEPTED");
  assert.ok(messages.some(message => message.includes("Email NOT confirmed sent")));
  assert.ok(!decisionEmails.some(email => email.decision === "OFFERED"), "One-step acceptance must not send an intermediate offer email");
  assert.equal(
    (await (await context.request.get(origin + "/api/auth/route-user")).json())
      .destination,
    "/admin",
    "Roster acceptance must preserve owner role",
  );
  const repeatedOffer = await context.request.post(
    origin + "/api/admin/rosters/offer",
    {
      headers: { Origin: origin },
      data: { tryout_submission_id: registration, team_id: team },
    },
  );
  assert.equal(repeatedOffer.status(), 200);
  assert.equal((await repeatedOffer.json()).already_accepted, true);
  assert.equal(
    (await context.request.get(origin + "/api/admin/finance/setup")).status(),
    200,
  );
  await page.goto(origin + "/admin/tryouts/payments");
  await page.getByLabel("Update payment for Sam Example").waitFor();
  page.once("dialog", (dialog) => dialog.accept("verified-fixture-reference"));
  await page.getByLabel("Update payment for Sam Example").selectOption("PAID");
  await page.getByText("Verified collected: $20", { exact: false }).waitFor();
  async function fillRegistration() {
    await guest.goto(origin + "/tryouts");
    const fields = {
      "Athlete First Name": "Test",
      "Athlete Last Name": "Registrant",
      "Date of Birth": "2014-01-01",
      School: "Fixture School",
      "Current Age": "12",
      Grade: "7th",
      "Years Playing Football": "3",
      "Relationship To Athlete": "Parent",
      City: "Ashburn",
      State: "VA",
      "Parent Guardian Name": "Example Parent",
      "Parent Email": "test@example.invalid",
      "Parent Phone": "5555550123",
      "Emergency Contact": "Example Emergency",
      "Emergency Phone": "5555550124",
    };
    for (const [name, value] of Object.entries(fields)) {
      const input = guest.locator(`[name="${name}"]`);
      if ((await input.evaluate((el) => el.tagName)) === "SELECT")
        await input.selectOption(value);
      else await input.fill(value);
    }
    await guest.locator('[name="Tryout Division"]').selectOption("12U");
    await guest
      .locator('[name="Primary Position"]')
      .selectOption("Quarterback");
    await guest.locator('[name="Previous 7v7 Experience"]').selectOption("No");
    await guest
      .locator('[name="Athlete Headshot"]')
      .setInputFiles({
        name: "headshot.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlGkAAAAASUVORK5CYII=",
          "base64",
        ),
      });
    for (const name of [
      "Information Confirmation",
      "Tryout Communication Consent",
      "Roster Understanding",
    ])
      await guest.locator(`[name="${name}"]`).check();
  }
  await fillRegistration();
  assert.deepEqual(
    await guest
      .locator("form [required]")
      .evaluateAll((elements) =>
        elements.filter((el) => !el.checkValidity()).map((el) => el.name),
      ),
    [],
  );
  await guest
    .getByRole("button", { name: "Register Athlete", exact: true })
    .click();
  await guest.waitForURL(origin+"/tryouts/success");
  assert.equal(new URL(guest.url()).search, "");
  await guest.getByRole("heading",{name:"Test Registrant",exact:true}).waitFor();
  assert.equal(await guest.getByText("Payment confirmed",{exact:true}).count(),0);
  await guest.getByRole("link",{name:"Pay $20 with Stripe",exact:true}).waitFor();
  assert.equal(await guest.getByRole("link",{name:"Pay $20 with Stripe",exact:true}).getAttribute("href"),"https://buy.stripe.com/5kQfZa9Op1yj2Cq0yt3F600");
  assert.equal(await guest.getByRole("link",{name:"Pay $20 with Venmo",exact:true}).getAttribute("href"),"https://venmo.com/code?user_id=4448738877638638119&created=1792019750.353775&printed=1");
  await guest.reload();
  await guest.getByRole("heading",{name:"Test Registrant",exact:true}).waitFor();
  assert.ok(
    (await guest.locator("h1").textContent()).includes("Registration Complete"),
  );
  await fillRegistration();
  await guest
    .getByRole("button", { name: "Register Athlete", exact: true })
    .click();
  await guest
    .getByRole("alert")
    .filter({ hasText: "already registered" })
    .waitFor();
  assert.equal(
    await guest.locator('[name="Athlete First Name"]').inputValue(),
    "Test",
  );
  assert.equal(uploads, 2);
  assert.equal(removed, 1);
  for (const route of ["/", "/tryouts", "/login", "/7v7"]) {
    await guest.goto(origin + route);
    assert.equal((await guest.content()).includes("$1,000.00"), false);
  }
  const rosterRead=await context.request.get(origin+"/api/admin/rosters");
  assert.equal(rosterRead.status(),200,await rosterRead.text());
  assert.ok((await rosterRead.json()).teams[0].assignments[0].athlete.headshot_url.includes("/storage/v1/object/sign/"));
  for(const route of ["/admin/teams","/admin/tryouts","/admin/tryouts/check-in?view=payments"]){
    await page.setViewportSize({width:390,height:844});await page.goto(origin+route,{waitUntil:"networkidle"});
    if (route === "/admin/tryouts") await page.getByRole("button", { name: "Show player cards" }).click();
    const photo=page.getByRole("img",{name:"Sam Example",exact:true}).first();
    await photo.waitFor().catch(error => { throw new Error("Athlete photo missing on " + route, { cause: error }); });await photo.evaluate(img=>img.decode());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,route+" admin mobile overflow");
  }
  console.log("ADMIN PHOTOS PASS: roster API uses existing headshot_path, returns signed URLs, and protected roster/tryout/check-in images decode at mobile width.");
  // Full public-site audit: real local production pages, synthetic registration/provider data.
  const publicRoutes=["/","/tryouts","/7v7","/about","/coaching","/training","/big-man","/camps","/girls-flag","/foundation","/apparel","/contact"];
  const audit=await anonymous.newPage();
  const consoleErrors=[];
  audit.on("pageerror",e=>pageErrors.push(e.message));
  audit.on("console",message=>{if(message.type()==="error")consoleErrors.push(message.text())});
  // Network policy blocks third-party map traffic; map selection is tested below, not map-provider delivery.
  await audit.route(/^https:\/\/(maps\.google\.com|www\.google\.com)\//,route=>route.fulfill({contentType:"text/html",body:"<!doctype html><title>Map provider excluded from isolated browser tests</title>"}));
  // The public apparel page uses its existing Shopify CDN; this offline suite cannot
  // reach that provider. Mock only these three exact asset URLs, preserving the image
  // decode, layout, alt text and link assertions without enabling external requests.
  const apparelFixtureImages = new Set([
    "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/CEE57C02-D5EC-4EED-80AE-704C109C281B_2.jpg?v=1796440045",
    "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/Screenshot2026-11-07at1.19.38AM.png?v=1794032444",
    "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/Screenshot2026-11-07at12.04.42AM.png?v=1794027976"
  ]);
  await audit.route(url=>apparelFixtureImages.has(url.href),route=>route.fulfill({
    status:200,contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlGkAAAAASUVORK5CYII=","base64")
  }));
  console.log("External Shopify asset delivery excluded from isolated test; three exact fixture images are decoded locally.");
  const internalLinks=new Set();
  const results=[];
  for(const width of [320,390,768,1440]){
    await audit.setViewportSize({width,height:900});
    for(const route of publicRoutes){
      const response=await audit.goto(origin+route,{waitUntil:"networkidle"});
      assert.equal(response.status(),200,route);
      assert.equal(await audit.locator("main h1").count(),1,route+" must have one main heading");
      assert.equal(await audit.locator("a a").count(),0,route+" nested links");
      assert.equal(await audit.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,route+" overflow at "+width);
      const text=await audit.locator("body").innerText();
      assert.equal(text.includes("\\n"),false,route+" stray escaped newline");
      assert.equal(/times (will be|are) announced|times.*not yet been announced/i.test(text),false,route+" stale time copy");
      assert.equal(/[→↗↓←↑]/.test(text),false,route+" decorative arrow");
      const images=audit.locator("main img");
      for(let index=0;index<await images.count();index++){
        const image=images.nth(index);await image.scrollIntoViewIfNeeded();
        await image.evaluate(img=>img.decode());
        assert.equal(await image.evaluate(img=>img.naturalWidth>0),true,route+" broken image");
      }
      assert.equal((await audit.title()).split("DMV Attack").length<=2,true,route+" duplicate brand title");
      for(const href of await audit.locator('a[href^="/"]').evaluateAll(links=>links.map(a=>a.getAttribute("href"))))internalLinks.add(href.split("#")[0].split("?")[0]||"/");
      results.push({route,width,status:response.status(),images:await images.count()});
    }
    await audit.goto(origin+"/tryouts",{waitUntil:"networkidle"});
    const events=audit.locator('article[aria-labelledby^="event-"]');assert.equal(await events.count(),2);
    for(const [index,date]of [[0,"Sunday, November 8, 2026"],[1,"Sunday, November 22, 2026"]]){
      assert.ok((await events.nth(index).innerText()).includes(date));
      assert.ok((await events.nth(index).innerText()).includes("3:00–4:30 PM"));
    }
    const stripeButton=audit.getByRole("link",{name:"Pay $20 with Stripe",exact:true}),venmoButton=audit.getByRole("link",{name:"Pay $20 with Venmo",exact:true});
    const sb=await stripeButton.boundingBox(),vb=await venmoButton.boundingBox();assert.ok(Math.abs(sb.height-vb.height)<1,"equal payment button heights");assert.ok(Math.abs(sb.width-vb.width)<1,"equal payment button widths");
    for(const button of [stripeButton,venmoButton]){assert.equal(await button.getAttribute("target"),"_blank");assert.match(await button.getAttribute("rel"),/noopener/);}
    if(width>=768)assert.ok(Math.abs(sb.y-vb.y)<1,"aligned payment buttons");
    await audit.locator('[name="Tryout Division"]').selectOption("18U");
    await audit.getByText("Sunday, November 22, 2026 · 3:00–4:30 PM EST",{exact:true}).waitFor();
    await audit.evaluate(()=>window.scrollTo(0,0));
    const directory=process.env.DMV_TEST_LOG_DIR||path.join(os.tmpdir(),"dmv-smoke");fs.mkdirSync(directory,{recursive:true});
    await audit.screenshot({path:path.join(directory,`tryouts-${width}.png`),fullPage:true});
  }
  for(const route of internalLinks){const response=await anonymous.request.get(origin+route);assert.ok(response.status()<400,route+" broken internal destination");}
  await audit.goto(origin+"/7v7");await audit.getByRole("button",{name:/Music City Mayhem/}).click();assert.match(await audit.locator("iframe").getAttribute("src"),/Murfreesboro/);
  await audit.setViewportSize({width:390,height:844});await audit.goto(origin+"/tryouts");await audit.getByRole("button",{name:"Toggle navigation menu"}).click();await audit.getByRole("navigation",{name:"Mobile navigation"}).getByRole("link",{name:"Coaches",exact:true}).click();await audit.waitForURL(origin+"/coaching");
  assert.equal(await audit.getByRole("button",{name:"Toggle navigation menu"}).getAttribute("aria-expanded"),"false");
  await audit.goto(origin+"/tryouts/success?id=DMV-LEGACY&athlete=Legacy%20Athlete&division=15U");await audit.getByRole("heading",{name:"Legacy Athlete",exact:true}).waitFor();await audit.waitForURL(origin+"/tryouts/success");
  assert.deepEqual(consoleErrors,[]);
  fs.writeFileSync(path.join(process.env.DMV_TEST_LOG_DIR||path.join(os.tmpdir(),"dmv-smoke"),"public-audit.json"),JSON.stringify({results,internalLinks:[...internalLinks],consoleErrors,externalPaymentCharges:"Not performed",maps:"Selection tested; provider delivery excluded"},null,2));
  console.log("PUBLIC AUDIT PASS: 12 public routes at 320/390/768/1440px, images, internal links, metadata, confirmed event cards, aligned payment links, selected division date, map selection, mobile navigation and private/legacy confirmation navigation.");
  await runFamilySuite();
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(databaseErrors, []);
  console.log(
    "BROWSER PASS: owner-only fee settings, deposits/installments, duplicate prevention, refunds/adjustments/history, reload persistence, role denial/CSRF, tryout payments, successful registration, duplicate error preservation, private price absence and four responsive widths. Local fixtures only.",
  );
  }
  }
} finally {
  if (browser) await browser.close();
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await new Promise((resolve) => server.once("exit", resolve));
  }
  await new Promise((resolve) => fixture.close(resolve));
  await db.close();
  const logDir =
    process.env.DMV_TEST_LOG_DIR || path.join(os.tmpdir(), "dmv-smoke");
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, "browser-server.log"), logs);
}
