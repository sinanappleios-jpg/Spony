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
const read = async (req, most = 2000) => {
  if (!(req.headers.get("content-type") || "").startsWith("application/json")) return null;
  const t = await req.text();
  if (t.length > most) return null;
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

/* Players. A phone asks for its number once and keeps the secret key; only that phone can collect the coins. */
const OPEN = { "access-control-allow-origin": "*" };
const nameOf = (v) => (typeof v === "string" ? v.replace(/[\p{C}<>]/gu, "").trim().slice(0, 20) : "");
const draw = () => String(10000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000));
async function join(db, req) {
  const b = await read(req);
  if (!b) return json({ why: "bad" }, 400, OPEN);
  if (await tooMany(db, req, "join", 20)) return json({ why: "many" }, 429, OPEN);
  const key = hex(crypto.getRandomValues(new Uint8Array(32))), hash = await sha(key), name = nameOf(b.name);
  let id = /^[1-9]\d{4}$/.test(b.id) ? String(b.id) : draw();
  for (let i = 0; i < 25; i++, id = draw()) {
    const r = await db.prepare("INSERT INTO players (id, key, name, at) VALUES (?,?,?,?) ON CONFLICT DO NOTHING").bind(id, hash, name, Date.now()).run();
    if (r.meta.changes) return json({ id, key }, 200, OPEN);
  }
  return json({ why: "full" }, 503, OPEN);
}
/* Signing in with Google. The phone brings the proof that Google signed for this game; only a hash of Google's number for
   the person is kept, never the address or a password. One Google account belongs to one player. */
const GOOGLE = "700918650920-vrihggoc1gjh1dj1npmb0rs4b8hggo28.apps.googleusercontent.com";
const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const part = (t) => JSON.parse(new TextDecoder().decode(bytes(t)));
async function googleId(env, token) {
  try {
    const [h, p, s] = token.split("."), head = part(h), v = part(p), now = Date.now() / 1e3;
    if (head.alg !== "RS256" || v.aud !== GOOGLE || !["https://accounts.google.com", "accounts.google.com"].includes(v.iss) || !(v.exp > now) || !(v.iat > now - 900) || !/^\d{5,40}$/.test(v.sub)) return null;
    const { keys } = await (await fetch(env.GOOGLE_CERTS || "https://www.googleapis.com/oauth2/v3/certs", { cf: { cacheTtl: 3600 } })).json(), jwk = keys.find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return (await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, bytes(s), new TextEncoder().encode(h + "." + p))) ? await sha("google:" + v.sub) : null;
  } catch (e) { console.error(e); return null; }
}
const mine = async (db, b) => /^\d{5}$/.test(b.id) && /^[0-9a-f]{64}$/.test(b.key) && !!(await db.prepare("SELECT 1 AS y FROM players WHERE id = ? AND key = ?").bind(b.id, await sha(b.key)).first());
async function signIn(db, req, env) {
  const say = (v, n = 200) => json(v, n, OPEN), b = await read(req, 6000);
  if (!b || typeof b.token !== "string") return say({ why: "bad" }, 400);
  if (await tooMany(db, req, "sign", 20)) return say({ why: "many" }, 429);
  const who = await googleId(env, b.token);
  if (!who) return say({ why: "token" }, 401);
  const here = await mine(db, b), had = await db.prepare("SELECT p.id, p.name, p.save FROM links l JOIN players p ON p.id = l.player WHERE l.who = ?").bind(who).first();
  if (had) {
    if (here && had.id === b.id) return say({ state: "linked", id: had.id });
    let coins = null; try { coins = JSON.parse(had.save).coins; } catch { }
    /* Another player stands behind this Google account: the phone asks the person first. */
    if (!b.take) return say({ state: "found", id: had.id, name: had.name, coins });
    const key = hex(crypto.getRandomValues(new Uint8Array(32)));
    await db.prepare("UPDATE players SET key = ? WHERE id = ?").bind(await sha(key), had.id).run();
    return say({ state: "back", id: had.id, key, name: had.name, save: had.save });
  }
  if (!here) return say({ state: "new" });
  const r = await db.prepare("INSERT INTO links (who, player, at) VALUES (?,?,?) ON CONFLICT DO NOTHING").bind(who, b.id, Date.now()).run();
  return r.meta.changes ? say({ state: "linked", id: b.id }) : say({ why: "other" }, 409);
}
/* `done` are the orders the phone has already put in the purse. An order that was handed out stays listed until then, so a
   dropped line loses nothing; the phone remembers each key, so nothing is counted twice. */
async function claim(db, req) {
  const b = await read(req, 24000);
  if (!b || !/^\d{5}$/.test(b.id) || !/^[0-9a-f]{64}$/.test(b.key)) return json({ why: "bad" }, 400, OPEN);
  const p = await db.prepare("SELECT name FROM players WHERE id = ? AND key = ?").bind(b.id, await sha(b.key)).first();
  if (!p) return json({ why: "player" }, 403, OPEN);
  const done = Array.isArray(b.done) ? b.done.filter((k) => /^[0-9a-f]{32}$/.test(k)).slice(0, 20) : [], now = Date.now(), name = nameOf(b.name), all = [];
  if (name && name !== p.name) all.push(db.prepare("UPDATE players SET name = ? WHERE id = ?").bind(name, b.id));
  /* The game as it stands, for the day the person signs in on another phone. */
  if (typeof b.save === "string" && b.save.length < 20000) all.push(db.prepare("UPDATE players SET save = ? WHERE id = ? AND EXISTS (SELECT 1 FROM links WHERE player = ?)").bind(b.save, b.id, b.id));
  for (const k of done) all.push(db.prepare("UPDATE orders SET got = ? WHERE key = ? AND player = ? AND given IS NOT NULL AND got IS NULL").bind(now, k, b.id));
  all.push(db.prepare("UPDATE orders SET given = ? WHERE key IN (SELECT key FROM orders WHERE player = ? AND state = 'ok' AND given IS NULL LIMIT 20)").bind(now, b.id));
  all.push(db.prepare("SELECT key, coins FROM orders WHERE player = ? AND given IS NOT NULL AND got IS NULL LIMIT 20").bind(b.id));
  return json({ coins: (await db.batch(all)).at(-1).results }, 200, OPEN);
}

async function order(db, req) {
  const b = await read(req);
  if (!b) return no("bad");
  const coins = Number(b.coins), iqd = PACKS[coins];
  if (!iqd || !WAYS.includes(b.way) || !/^\d{5}$/.test(b.player) || !/^07\d{9}$/.test(b.from) || !/^[0-9a-f]{32}$/.test(b.ref)) return no("bad");
  if (b.iqd !== iqd) return no("price", 409);
  if (!(await isOpen(db))) return no("closed", 403);
  if (await tooMany(db, req, "order", 6)) return no("many", 429);
  if (!(await db.prepare("SELECT 1 AS y FROM players WHERE id = ?").bind(b.player).first())) return no("player", 404);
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
    const { results } = await db.prepare('SELECT key, code, player, coins, iqd, way, sender AS "from", at, state, given, got, (SELECT name FROM players WHERE id = player) AS name FROM orders ORDER BY state = \'wait\' DESC, at DESC LIMIT 300').all();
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
    const r = await db.prepare("UPDATE orders SET state = ?, seen = ? WHERE key = ? AND given IS NULL").bind(b.state, Date.now(), b.key).run();
    /* Coins that are already in the game cannot be called back. */
    return r.meta.changes ? json({ ok: true }) : no("given", 409);
  }
  return no("bad");
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname, db = env.DB, GET = req.method === "GET", POST = req.method === "POST";
    if (path.startsWith("/api/")) {
      try {
        if (path === "/api/shop" && GET) return json({ open: await isOpen(db) });
        if (path === "/api/orders" && POST) return await order(db, req);
        if (path === "/api/login" && POST) return await login(db, req);
        if (path === "/api/admin" && (GET || POST)) return await admin(db, req);
        if (["/api/player", "/api/claim", "/api/signin"].includes(path)) {
          if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...OPEN, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" } });
          if (POST) return path === "/api/player" ? await join(db, req) : path === "/api/signin" ? await signIn(db, req, env) : await claim(db, req);
        }
        const who = /^\/api\/player\/(\d{5})$/.exec(path)?.[1];
        if (who && GET) {
          if (await tooMany(db, req, "who", 40)) return no("many", 429);
          const name = await db.prepare("SELECT name FROM players WHERE id = ?").bind(who).first("name");
          return name == null ? no("none", 404) : json({ name });
        }
        const key = /^\/api\/orders\/([0-9a-f]{32})$/.exec(path)?.[1];
        if (key && GET) {
          const state = await db.prepare("SELECT CASE WHEN got IS NOT NULL THEN 'in' ELSE state END AS state FROM orders WHERE key = ?").bind(key).first("state");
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
