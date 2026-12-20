// Shared trip state for the road trip app: where the car is, which snacks and
// movies are hidden, and any snacks or movies the grown-ups added.
// GET /api/trip returns the state; POST /api/trip takes one change or a list of them.
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

// ---- phone alerts (web push) ----
// The signing key is made on the server the first time it is needed and kept in a private
// store; only its public half is ever sent out. Phone subscriptions live there too, never in
// the trip state that every tablet can read.
const BUD = [["🦊", "Fox"], ["🐻", "Bear"], ["🐰", "Bunny"], ["🐸", "Frog"], ["🦁", "Lion"], ["🐧", "Penguin"], ["🦄", "Unicorn"], ["🐶", "Puppy"], ["🐱", "Kitty"], ["🐵", "Monkey"]];
const b64u = (buf) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const secrets = () => getStore({ name: "road-trip-secrets", consistency: "strong" });
async function vapid() {
  const sec = secrets();
  let v = await sec.get("vapid", { type: "json" });
  if (!v) {
    const e = crypto.createECDH("prime256v1");
    e.generateKeys();
    await sec.setJSON("vapid", { pub: b64u(e.getPublicKey()), priv: b64u(e.getPrivateKey()) }, { onlyIfNew: true });
    v = await sec.get("vapid", { type: "json" });
  }
  return v;
}
async function pushTo(subs, payload) {
  if (!subs.length) return { sent: 0, gone: [] };
  const webpush = (await import("web-push")).default;
  const v = await vapid();
  webpush.setVapidDetails("https://arewethereyet-christmas.netlify.app", v.pub, v.priv);
  const gone = [];
  let sent = 0;
  await Promise.allSettled(subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 900, urgency: "high" })
    .then(() => { sent++; })
    .catch((err) => { if (err && (err.statusCode === 404 || err.statusCode === 410)) gone.push(s.endpoint); })));
  return { sent, gone };
}
async function handlePush(ops, me) {
  const sec = secrets();
  let subs = (await sec.get("subs", { type: "json" })) || [];
  let changed = false, result = null;
  for (const o of ops) {
    if (o.op === "pushsub" && o.sub && typeof o.sub.endpoint === "string" && /^https:\/\//.test(o.sub.endpoint) && o.sub.keys && o.sub.keys.p256dh && o.sub.keys.auth) {
      subs = subs.filter((x) => x.endpoint !== o.sub.endpoint).concat({ endpoint: o.sub.endpoint.slice(0, 1000), keys: { p256dh: String(o.sub.keys.p256dh).slice(0, 200), auth: String(o.sub.keys.auth).slice(0, 100) }, dev: str(o.dev, 40), t: Date.now() }).slice(-8);
      changed = true;
    } else if (o.op === "pushunsub") {
      subs = subs.filter((x) => x.endpoint !== o.endpoint && !(o.dev && x.dev === str(o.dev, 40)));
      changed = true;
    } else if (o.op === "pushtest") {
      const mine = subs.filter((x) => x.dev === str(o.dev, 40));
      result = await pushTo(mine, { title: "🔔 Alerts are on!", body: "You will get a ping when a kid sends a request.", tag: "test" });
      if (result.gone.length) { subs = subs.filter((x) => !result.gone.includes(x.endpoint)); changed = true; }
    }
  }
  if (changed) await sec.setJSON("subs", subs);
  return result;
}
async function alertNew(reqs) {
  const sec = secrets();
  let subs = (await sec.get("subs", { type: "json" })) || [];
  for (const r of reqs) {
    const b = BUD[r.w] || ["🙂", "Someone"];
    const { gone } = await pushTo(subs, {
      title: b[0] + " " + b[1] + (r.k === "h" ? " needs " : " wants ") + r.n,
      body: r.k === "h" ? "Help request from the back seat" : r.k === "m" ? "Movie request" : "Snack request",
      tag: "req-" + r.id,
    });
    if (gone.length) { subs = subs.filter((x) => !gone.includes(x.endpoint)); await sec.setJSON("subs", subs); }
  }
}


const KEY = "state";
const MAX_ITEMS = 60;
const headers = { "content-type": "application/json", "cache-control": "no-store" };

const blank = () => ({ at: 0, hide: {}, add: { s: [], m: [] }, req: [], stars: {}, quiet: false, shut: false, pos: null, dir: "out", plan: {}, qty: {}, t: 0 });
const str = (v, n = 80) => String(v == null ? "" : v).slice(0, n);
const id = (v) => str(v, 40).replace(/[^\w-]/g, "");

function cleanItem(k, it) {
  if (!it || typeof it !== "object") return null;
  const out = { id: id(it.id), e: str(it.e, 8), n: str(it.n), t: Number(it.t) || Date.now() };
  if (!out.id || !out.n) return null;
  if (k === "m") {
    out.m = Math.max(0, Math.min(300, parseInt(it.m, 10) || 0));
    out.c = /^#[0-9a-f]{6}$/i.test(it.c) ? it.c : "#c8102e";
    out.g = "More movies";
  } else {
    out.c = str(it.c, 30);
  }
  return out;
}

function apply(st, o) {
  if (!o || typeof o !== "object") return;
  if (o.op === "at") {
    st.at = Math.max(0, Math.min(50, parseInt(o.at, 10) || 0));
    st.pos = null; // a stop picked by hand replaces the phone's location
  } else if (o.op === "pos") {
    // the grown-up's phone location, already matched to the route by the app
    const n = (v, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null; };
    const la = n(o.la, -90, 90), lo = n(o.lo, -180, 180), h = n(o.h, 0, 100);
    if (la === null || lo === null || h === null) return;
    st.pos = { la, lo, h, mi: n(o.mi, 0, 5000) || 0, t: Date.now() };
    st.at = Math.max(0, Math.min(50, parseInt(o.at, 10) || 0));
  }
  else if (o.op === "hide") {
    const k = id(o.id);
    if (!k) return;
    if (o.off) st.hide[k] = true;
    else delete st.hide[k];
  } else if (o.op === "add") {
    const k = o.k === "m" ? "m" : "s";
    const it = cleanItem(k, o.item);
    if (!it) return;
    st.add[k] = st.add[k].filter((x) => x.id !== it.id).concat(it).slice(-MAX_ITEMS);
  } else if (o.op === "del") {
    const k = id(o.id);
    st.add.s = st.add.s.filter((x) => x.id !== k);
    st.add.m = st.add.m.filter((x) => x.id !== k);
    delete st.hide[k];
  } else if (o.op === "req") {
    // a kid's snack or movie request, shown on the grown-up's phone until marked done
    const r = o.r || {};
    const it = { id: id(r.id), w: Math.max(0, Math.min(20, parseInt(r.w, 10) || 0)), k: r.k === "m" ? "m" : r.k === "h" ? "h" : "s", i: id(r.i), n: str(r.n), e: str(r.e, 8), img: str(r.img, 40).replace(/[^\w.-]/g, ""), t: Number(r.t) || Date.now() };
    if (!it.id || !it.n) return;
    st.req = st.req.filter((x) => x.id !== it.id).concat(it).slice(-40);
  } else if (o.op === "reqdone") {
    // marking a snack order done uses one up, if we are counting that snack
    const k = id(o.id), r = st.req.find((x) => x.id === k);
    if (r && r.k === "s" && r.i && st.qty[r.i] > 0) st.qty[r.i]--;
    st.req = st.req.filter((x) => x.id !== k);
  } else if (o.op === "qty") {
    // how many of a snack we have; blank means we are not counting it
    const k = id(o.id);
    if (!k) return;
    const n = parseInt(o.n, 10);
    if (o.n === null || o.n === "" || !Number.isFinite(n)) delete st.qty[k];
    else st.qty[k] = Math.max(0, Math.min(999, n));
  } else if (o.op === "qtyd") {
    const k = id(o.id);
    if (!k) return;
    const d = o.d < 0 ? -1 : 1;
    if (st.qty[k] === undefined) { if (d > 0) st.qty[k] = 1; }
    else st.qty[k] = Math.max(0, Math.min(999, st.qty[k] + d));
  } else if (o.op === "reqclear") {
    st.req = [];
  } else if (o.op === "star") {
    // stars a grown-up gives a kid's buddy; never below zero
    const w = String(Math.max(0, Math.min(20, parseInt(o.w, 10) || 0)));
    const n = Math.max(0, Math.min(999, (st.stars[w] || 0) + (o.d < 0 ? -1 : 1)));
    st.stars[w] = n;
  } else if (o.op === "dir") {
    // which way we are driving: to Mesa ("out") or back home ("home"); starts the van over
    st.dir = o.v === "home" ? "home" : "out";
    st.at = 0;
    st.pos = null;
  } else if (o.op === "plan") {
    // a planned stop in a town on the route: lunch, gas, potty, play or the night's hotel
    const town = str(o.n, 30);
    if (!town) return;
    if (["lunch", "gas", "potty", "play", "sleep"].includes(o.k)) st.plan[town] = o.k;
    else delete st.plan[town];
  } else if (o.op === "planclear") {
    st.plan = {};
  } else if (o.op === "flag") {
    // grown-up switches every tablet follows: quiet time, snack shack closed
    if (o.f === "quiet" || o.f === "shut") st[o.f] = !!o.v;
  } else if (o.op === "reset") {
    st.hide = {};
    st.add = { s: [], m: [] };
  }
}

export default async (req) => {
  const store = getStore({ name: "road-trip", consistency: "strong" });
  const saved = await store.get(KEY, { type: "json" });
  const st = Object.assign(blank(), saved || {});
  st.hide = st.hide && typeof st.hide === "object" ? st.hide : {};
  st.add = { s: (st.add && st.add.s) || [], m: (st.add && st.add.m) || [] };
  st.req = Array.isArray(st.req) ? st.req : [];
  st.stars = st.stars && typeof st.stars === "object" ? st.stars : {};
  st.plan = st.plan && typeof st.plan === "object" ? st.plan : {};
  st.qty = st.qty && typeof st.qty === "object" ? st.qty : {};
  st.dir = st.dir === "home" ? "home" : "out";

  if (req.method === "GET") {
    if (new URL(req.url).searchParams.get("vapid")) return new Response(JSON.stringify({ pub: (await vapid()).pub }), { headers });
    return new Response(JSON.stringify(st), { headers });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let ops;
  try {
    const body = await req.json();
    ops = Array.isArray(body) ? body : [body];
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  ops = ops.slice(0, 100).filter((o) => o && typeof o === "object");
  const pushOps = ops.filter((o) => typeof o.op === "string" && o.op.startsWith("push"));
  const before = new Set(st.req.map((r) => r.id));
  ops.filter((o) => !pushOps.includes(o)).forEach((o) => apply(st, o));
  const fresh = st.req.filter((r) => !before.has(r.id));
  let pushed = null;
  if (pushOps.length) pushed = await handlePush(pushOps);
  if (pushOps.length === ops.length) return new Response(JSON.stringify(Object.assign({}, st, { pushed })), { headers });
  st.t = Date.now();
  await store.setJSON(KEY, st);
  if (fresh.length) { try { await alertNew(fresh); } catch (e) { console.log("push failed", e && e.message); } }
  return new Response(JSON.stringify(st), { headers });
};

export const config = { path: "/api/trip" };
