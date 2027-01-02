import { randomInt } from "node:crypto";
import { PACKS, WAYS, body, isOpen, json, orders } from "../../lib/shop.mjs";

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const shown = (o: any, key: string) => ({ key, code: o.code, player: o.player, coins: o.coins, iqd: o.iqd, state: o.state });

export default async (req: Request) => {
  const b = await body(req);
  if (!b) return json({ why: "bad" }, 400);
  const coins = Number(b.coins), iqd = (PACKS as any)[coins];
  if (!iqd || !WAYS.includes(b.way) || !/^\d{5}$/.test(b.player) || !/^07\d{9}$/.test(b.from) || !/^[0-9a-f]{32}$/.test(b.ref)) return json({ why: "bad" }, 400);
  if (b.iqd !== iqd) return json({ why: "price" }, 409);
  if (!(await isOpen())) return json({ why: "closed" }, 403);
  const key = new Date().toISOString().slice(0, 7) + "-" + b.ref;
  const code = Array.from({ length: 5 }, () => ABC[randomInt(32)]).join("");
  const o = { code, player: b.player, coins, iqd, way: b.way, from: b.from, at: Date.now(), state: "wait" };
  /* The same press sent twice, as on a weak line, stays one order. */
  const made = await orders().setJSON(key, o, { onlyIfNew: true });
  return json(shown(made.modified ? o : await orders().get(key, { type: "json" }), key));
};
export const config = { path: "/api/orders", method: "POST", rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 6 } };
