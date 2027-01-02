/* Onyx Pool coin shop: pages, orders and the owner's desk. */
/* The price always comes from here, never from the buyer's phone. */
const PACKS = { 2000: 2000, 5000: 4750, 10000: 9200, 25000: 22500, 50000: 43000, 100000: 80000 };
const WAYS = ["fib", "qi", "asia"];
/* SHA-256 of the one-time code that lets the owner choose the first password. */
const SETUP = "6b3ba8e2146965e9f306e52e513f511da65b0426d5f8087c19c99bdff24226a1";
const DAY = 864e5, DAYS = 30;
const HEAD = {
  "x-frame-options": "DENY", "x-content-type-options": "nosniff", "referrer-policy": "same-origin",
  "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const hex = (b) => [...new Uint8Array(b)].map((n) => n.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const json = (v, status = 200, more = {}) => Response.json(v, { status, headers: { "cache-control": "no-store", ...HEAD, ...more } });
const no = (why, status = 400) => json({ why }, status);
const read = async (req) => {
  if (!(req.headers.get("content-type") || "").startsWith("application/json")) return null;
  const t = await req.text();
  if (t.length > 2000) return null;
  try { const v = JSON.parse(t); return v && typeof v === "object" ? v : null; } catch { return null; }
};
const get = (db, name) => db.prepare("SELECT value FROM settings WHERE name = ?").bind(name).first("value");
const isOpen = async (db) => (await get(db, "open")) === "1";

/* At most `most` tries a minute from one address. Addresses are kept only hashed, and only for a minute or so. */
async function tooMany(db, req, what, most) {
  const now = Date.now(), who = what + (await sha(what + (req.headers.get("cf-connecting-ip") || "")));
  const [, n] = await db.batch([
    db.prepare("DELETE FROM tries WHERE at < ?").bind(now - 6e4),
    db.prepare("SELECT count(*) AS n FROM tries WHERE who = ?").bind(who),
    db.prepare("INSERT INTO tries (who, at) VALUES (?, ?)").bind(who, now),
  ]);
  return n.results[0].n >= most;
}
const cookie = (v, age) => ({ "set-cookie": `onyx=${v}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}` });
const tokenOf = (req) => /(?:^|;\s*)onyx=([0-9a-f]{64})/.exec(req.headers.get("cookie") || "")?.[1];
async function signedIn(db, req) {
  const t = tokenOf(req);
  return !!t && !!(await db.prepare("SELECT 1 AS y FROM sessions WHERE id = ? AND until > ?").bind(await sha(t), Date.now()).first());
}
async function session(db) {
  const t = hex(crypto.getRandomValues(new Uint8Array(32))), now = Date.now();
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE until < ?").bind(now),
    db.prepare("INSERT INTO sessions (id, until) VALUES (?, ?)").bind(await sha(t), now + DAYS * DAY),
  ]);
  return json({ ok: true }, 200, cookie(t, DAYS * 86400));
}

/* `pass` is not the password: the browser sends a key made from it (PBKDF2, 600,000 rounds). */
async function login(db, req) {
  if (await tooMany(db, req, "login", 6)) return no("many", 429);
  const b = await read(req);
  if (!b || !/^[0-9a-f]{64}$/.test(b.pass)) return no("bad");
  const kept = await sha("onyx:" + b.pass);
  if (b.code) {
    if ((await sha(String(b.code).toUpperCase().replace(/[^A-Z0-9]/g, ""))) !== SETUP) return no("code", 403);
    const made = await db.prepare("INSERT INTO settings (name, value) VALUES ('owner', ?) ON CONFLICT DO NOTHING").bind(kept).run();
    return made.meta.changes ? session(db) : no("used", 409);
  }
  const owner = await get(db, "owner");
  if (!owner) return no("none", 409);
  return (await sha(owner)) === (await sha(kept)) ? session(db) : no("wrong", 401);
}

async function order(db, req) {
  const b = await read(req);
  if (!b) return no("bad");
  const coins = Number(b.coins), iqd = PACKS[coins];
  if (!iqd || !WAYS.includes(b.way) || !/^\d{5}$/.test(b.player) || !/^07\d{9}$/.test(b.from) || !/^[0-9a-f]{32}$/.test(b.ref)) return no("bad");
  if (b.iqd !== iqd) return no("price", 409);
  if (!(await isOpen(db))) return no("closed", 403);
  if (await tooMany(db, req, "order", 6)) return no("many", 429);
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = [...crypto.getRandomValues(new Uint8Array(5))].map((n) => abc[n % 32]).join("");
  /* The same press sent twice, as on a weak line, stays one order. */
  await db.prepare("INSERT INTO orders (key, code, player, coins, iqd, way, sender, at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING")
    .bind(b.ref, code, b.player, coins, iqd, b.way, b.from, Date.now()).run();
  return json(await db.prepare("SELECT key, code, player, coins, iqd, state FROM orders WHERE key = ?").bind(b.ref).first());
}

async function admin(db, req) {
  if (!(await signedIn(db, req))) return no("login", 401);
  if (req.method === "GET") {
    const { results } = await db.prepare('SELECT key, code, player, coins, iqd, way, sender AS "from", at, state FROM orders ORDER BY state = \'wait\' DESC, at DESC LIMIT 300').all();
    const sum = await db.prepare("SELECT coalesce(sum(iqd), 0) AS n FROM orders WHERE state = 'ok'").first("n");
    return json({ open: await isOpen(db), sum, rows: results });
  }
  const b = await read(req);
  if (b?.do === "logout") {
    await db.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha(tokenOf(req))).run();
    return json({ ok: true }, 200, cookie("", 0));
  }
  if (b?.do === "open" && typeof b.open === "boolean") {
    await db.prepare("INSERT INTO settings (name, value) VALUES ('open', ?1) ON CONFLICT (name) DO UPDATE SET value = ?1").bind(b.open ? "1" : "0").run();
    return json({ open: b.open });
  }
  if (b?.do === "mark" && ["wait", "ok", "no"].includes(b.state) && typeof b.key === "string") {
    const r = await db.prepare("UPDATE orders SET state = ?, seen = ? WHERE key = ?").bind(b.state, Date.now(), b.key).run();
    return r.meta.changes ? json({ ok: true }) : no("none", 404);
  }
  return no("bad");
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname, db = env.DB, GET = req.method === "GET", POST = req.method === "POST";
    if (url.hostname === "www.onyxpool.shop") { url.hostname = "onyxpool.shop"; return Response.redirect(url, 301); }
    if (path.startsWith("/api/")) {
      try {
        if (path === "/api/shop" && GET) return json({ open: await isOpen(db) });
        if (path === "/api/orders" && POST) return await order(db, req);
        if (path === "/api/login" && POST) return await login(db, req);
        if (path === "/api/admin" && (GET || POST)) return await admin(db, req);
        const key = /^\/api\/orders\/([0-9a-f]{32})$/.exec(path)?.[1];
        if (key && GET) {
          const state = await db.prepare("SELECT state FROM orders WHERE key = ?").bind(key).first("state");
          return state ? json({ state }) : no("none", 404);
        }
        return no("none", 404);
      } catch (e) { console.error(e); return no("down", 500); }
    }
    if (!GET && req.method !== "HEAD") return new Response(null, { status: 405 });
    if (path === "/admin/") return Response.redirect(new URL("/admin", url), 301);
    const res = await env.ASSETS.fetch(path === "/admin" ? new Request(new URL("/", url), req) : req);
    const out = new Response(res.body, res);
    for (const k in HEAD) out.headers.set(k, HEAD[k]);
    if (/\.(webp|woff2)$/.test(path) && res.ok) out.headers.set("cache-control", "public, max-age=604800");
    return out;
  },
};
