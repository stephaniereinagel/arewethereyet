// Multiplayer games between the tablets: Tic-Tac-Toe, Sea Battle and Reindeer Race.
// One room per game. Each tablet sends its own device id ("me"); seats belong to a device,
// and a device may hold more than one seat (pass-and-play), except in Sea Battle.
// GET /api/game?room=ttt&me=ID returns the room as that device may see it.
// POST /api/game {room, me, op, ...} makes a change and returns the same view.
import { getStore } from "@netlify/blobs";

const ROOMS = ["ttt", "bs", "race"];
const MAX = { ttt: 2, bs: 2, race: 4 };
const HEAD = { "content-type": "application/json", "cache-control": "no-store" };
const BS_N = 5;
const BS_SHIPS = [3, 2, 2];
const RACE_END = 24;
const JUMPS = { 3: 9, 10: 16, 15: 20, 12: 5, 18: 11, 23: 17 };
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const rnd = (n) => Math.floor(Math.random() * n);
const dev = (v) => String(v || "").replace(/[^\w-]/g, "").slice(0, 40);
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HEAD });

function fresh(room) {
  const s = { room, v: 1, seats: [], st: "lobby", turn: 0, win: null, last: null, t: Date.now() };
  if (room === "ttt") s.b = Array(9).fill(-1);
  if (room === "bs") { s.ships = []; s.shots = []; }
  if (room === "race") s.pos = [];
  return s;
}

function placeShips() {
  for (;;) {
    const taken = new Set(), ships = [];
    for (const len of BS_SHIPS) {
      for (let tries = 0; tries < 200; tries++) {
        const hor = rnd(2) === 0;
        const r = rnd(hor ? BS_N : BS_N - len + 1), c = rnd(hor ? BS_N - len + 1 : BS_N);
        const cells = [...Array(len)].map((_, i) => (hor ? r * BS_N + c + i : (r + i) * BS_N + c));
        if (cells.every((k) => !taken.has(k))) { cells.forEach((k) => taken.add(k)); ships.push(cells); break; }
      }
    }
    if (ships.length === BS_SHIPS.length) return ships;
  }
}

function startIfReady(s) {
  if (s.st !== "lobby") return;
  if ((s.room === "ttt" || s.room === "bs") && s.seats.length === 2) { s.st = "play"; s.turn = rnd(2); }
}

// Same players, fresh board.
function replay(s) {
  const n = fresh(s.room);
  n.v = s.v; n.seats = s.seats;
  if (n.room === "bs") { n.ships = n.seats.map(() => placeShips()); n.shots = n.seats.map(() => ({})); }
  if (n.room === "race") n.pos = n.seats.map(() => 0);
  startIfReady(n);
  if (n.room === "race" && n.seats.length >= 2) { n.st = "play"; n.turn = 0; }
  return n;
}

function apply(s, o, me) {
  const owns = (i) => !!s.seats[i] && s.seats[i].dev === me;
  if (o.op === "clear") return fresh(s.room);
  if (o.op === "reset") return replay(s);
  if (o.op === "join") {
    const w = parseInt(o.w, 10);
    if (s.st !== "lobby" || !(w >= 0 && w < 10) || s.seats.length >= MAX[s.room]) return null;
    if (s.seats.some((x) => x.w === w)) return null;
    if (s.room === "bs" && s.seats.some((x) => x.dev === me)) return null;
    s.seats.push({ w, dev: me });
    if (s.room === "bs") { s.ships.push(placeShips()); s.shots.push({}); }
    if (s.room === "race") s.pos.push(0);
    startIfReady(s);
    return s;
  }
  if (o.op === "leave") {
    const i = parseInt(o.seat, 10);
    if (s.st !== "lobby" || !owns(i)) return null;
    s.seats.splice(i, 1);
    if (s.room === "bs") { s.ships.splice(i, 1); s.shots.splice(i, 1); }
    if (s.room === "race") s.pos.splice(i, 1);
    return s;
  }
  if (o.op === "start") {
    if (s.room !== "race" || s.st !== "lobby" || s.seats.length < 2 || !s.seats.some((x) => x.dev === me)) return null;
    s.st = "play"; s.turn = 0;
    return s;
  }
  if (o.op === "shuffle") {
    const i = parseInt(o.seat, 10);
    if (s.room !== "bs" || !owns(i) || s.shots.some((x) => Object.keys(x).length)) return null;
    s.ships[i] = placeShips();
    return s;
  }
  if (o.op !== "move" || s.st !== "play" || !owns(s.turn)) return null;
  const k = parseInt(o.k, 10);
  if (s.room === "ttt") {
    if (!(k >= 0 && k < 9) || s.b[k] !== -1) return null;
    s.b[k] = s.turn;
    s.last = { by: s.turn, k };
    if (LINES.some((l) => l.every((x) => s.b[x] === s.turn))) { s.st = "over"; s.win = s.turn; }
    else if (s.b.every((x) => x !== -1)) { s.st = "over"; s.win = -1; }
    else s.turn = 1 - s.turn;
    return s;
  }
  if (s.room === "bs") {
    const me2 = s.turn, opp = 1 - me2;
    if (!(k >= 0 && k < BS_N * BS_N) || s.shots[me2][k]) return null;
    const ship = s.ships[opp].find((sh) => sh.includes(k));
    s.shots[me2][k] = ship ? "h" : "m";
    const sunk = !!ship && ship.every((x) => s.shots[me2][x] === "h");
    s.last = { by: me2, k, hit: !!ship, sunk };
    if (s.ships[opp].every((sh) => sh.every((x) => s.shots[me2][x] === "h"))) { s.st = "over"; s.win = me2; }
    else s.turn = opp;
    return s;
  }
  if (s.room === "race") {
    const roll = 1 + rnd(6), from = s.pos[s.turn];
    let to = Math.min(RACE_END, from + roll);
    const jump = JUMPS[to];
    s.last = { by: s.turn, roll, from, to, jump: jump === undefined ? null : jump };
    if (jump !== undefined) to = jump;
    s.pos[s.turn] = to;
    if (to >= RACE_END) { s.st = "over"; s.win = s.turn; }
    else s.turn = (s.turn + 1) % s.seats.length;
    return s;
  }
  return null;
}

// What one device may see: its own boats, but only sunk boats of the other player until the game ends.
function view(s, me) {
  const c = JSON.parse(JSON.stringify(s));
  c.mine = s.seats.map((x, i) => (x.dev === me ? i : -1)).filter((i) => i >= 0);
  c.seats = s.seats.map((x) => ({ w: x.w }));
  if (s.room === "bs") {
    c.ships = s.ships.map((sh, i) => {
      if (c.mine.includes(i) || s.st === "over") return sh;
      const other = s.shots[1 - i] || {};
      return sh.filter((cells) => cells.every((x) => other[x] === "h"));
    });
  }
  c.rules = { n: BS_N, end: RACE_END, jumps: JUMPS, max: MAX[s.room] };
  return c;
}

export default async (req) => {
  const store = getStore({ name: "road-trip-games", consistency: "strong" });
  if (req.method === "GET") {
    const u = new URL(req.url);
    const room = u.searchParams.get("room"), me = dev(u.searchParams.get("me"));
    if (!ROOMS.includes(room)) return json({ error: "no such game" }, 400);
    const s = (await store.get(room, { type: "json" })) || fresh(room);
    return json(view(s, me));
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  let o;
  try { o = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const room = o && o.room, me = dev(o && o.me);
  if (!ROOMS.includes(room) || !me) return json({ error: "bad request" }, 400);
  const cur = (await store.get(room, { type: "json" })) || fresh(room);
  const next = apply(JSON.parse(JSON.stringify(cur)), o, me);
  if (!next) return json(view(cur, me));
  next.v = (cur.v || 0) + 1;
  next.t = Date.now();
  await store.setJSON(room, next);
  return json(view(next, me));
};

export const config = { path: "/api/game" };
