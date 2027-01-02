import { getStore } from "@netlify/blobs";
import { scryptSync, randomBytes, createHash, timingSafeEqual } from "node:crypto";

/* What is sold. The price always comes from here, never from the buyer's phone. */
export const PACKS = { 2000: 2000, 5000: 4750, 10000: 9200, 25000: 22500, 50000: 43000, 100000: 80000 };
export const WAYS = ["fib", "qi", "asia"];
/* SHA-256 of the one-time code that lets the owner choose the first password. */
const SETUP = "6b3ba8e2146965e9f306e52e513f511da65b0426d5f8087c19c99bdff24226a1";

const store = (name) => getStore({ name, consistency: "strong" });
export const orders = () => store("orders");
const keys = () => store("keys");
export const sha = (s) => createHash("sha256").update(s).digest("hex");
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
export const body = async (req) => {
  if (!(req.headers.get("content-type") || "").startsWith("application/json")) return null;
  const text = await req.text();
  if (text.length > 2000) return null;
  try { const v = JSON.parse(text); return v && typeof v === "object" ? v : null; } catch { return null; }
};

export const isOpen = async () => (await keys().get("shop", { type: "json" }))?.open === true;
export const setOpen = (open) => keys().setJSON("shop", { open });

const DAYS = 30;
const cookie = (v, age) => `onyx=${v}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const newSession = async () => {
  const token = randomBytes(32).toString("hex");
  await keys().setJSON("session/" + sha(token), { until: Date.now() + DAYS * 864e5 });
  return json({ ok: true }, 200, { "set-cookie": cookie(token, DAYS * 86400) });
};
const tokenOf = (req) => /(?:^|;\s*)onyx=([0-9a-f]{64})/.exec(req.headers.get("cookie") || "")?.[1];

export async function signedIn(req) {
  const t = tokenOf(req);
  if (!t) return false;
  const s = await keys().get("session/" + sha(t), { type: "json" });
  return !!s && s.until > Date.now();
}
export async function setup(code, password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 200) return json({ why: "short" }, 400);
  if (!same(sha(String(code).toUpperCase().replace(/[^A-Z0-9]/g, "")), SETUP)) return json({ why: "code" }, 403);
  const salt = randomBytes(16).toString("hex");
  const made = await keys().setJSON("owner", { salt, hash: scryptSync(password, salt, 64).toString("hex") }, { onlyIfNew: true });
  return made.modified ? newSession() : json({ why: "used" }, 409);
}
export async function login(password) {
  const o = await keys().get("owner", { type: "json" });
  if (!o) return json({ why: "none" }, 409);
  const ok = typeof password === "string" && password.length <= 200 && same(scryptSync(password, o.salt, 64).toString("hex"), o.hash);
  return ok ? newSession() : json({ why: "wrong" }, 401);
}
export async function logout(req) {
  const t = tokenOf(req);
  if (t) await keys().delete("session/" + sha(t));
  return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
}
