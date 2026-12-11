// Shared trip state for the road trip app: where the car is, which snacks and
// movies are hidden, and any snacks or movies the grown-ups added.
// GET /api/trip returns the state; POST /api/trip takes one change or a list of them.
import { getStore } from "@netlify/blobs";

const KEY = "state";
const MAX_ITEMS = 60;
const headers = { "content-type": "application/json", "cache-control": "no-store" };

const blank = () => ({ at: 0, hide: {}, add: { s: [], m: [] }, req: [], stars: {}, quiet: false, shut: false, pos: null, dir: "out", plan: {}, t: 0 });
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
    const k = id(o.id);
    st.req = st.req.filter((x) => x.id !== k);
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
  st.dir = st.dir === "home" ? "home" : "out";

  if (req.method === "GET") return new Response(JSON.stringify(st), { headers });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let ops;
  try {
    const body = await req.json();
    ops = Array.isArray(body) ? body : [body];
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  ops.slice(0, 100).forEach((o) => apply(st, o));
  st.t = Date.now();
  await store.setJSON(KEY, st);
  return new Response(JSON.stringify(st), { headers });
};

export const config = { path: "/api/trip" };
