import { body, isOpen, json, logout, orders, setOpen, signedIn } from "../../lib/shop.mjs";

const month = (back: number) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back); return d.toISOString().slice(0, 7); };

export default async (req: Request) => {
  if (!(await signedIn(req))) return json({ why: "login" }, 401);
  if (req.method === "GET") {
    const keys = (await Promise.all([0, 1].map((m) => orders().list({ prefix: month(m) + "-" })))).flatMap((l) => l.blobs.map((x) => x.key));
    const rows = (await Promise.all(keys.map(async (key) => { const o: any = await orders().get(key, { type: "json" }); return o && { ...o, key }; }))).filter(Boolean);
    return json({ open: await isOpen(), rows });
  }
  const b = await body(req);
  if (!b) return json({ why: "bad" }, 400);
  if (b.do === "logout") return logout(req);
  if (b.do === "open" && typeof b.open === "boolean") { await setOpen(b.open); return json({ open: b.open }); }
  if (b.do === "mark" && ["wait", "ok", "no"].includes(b.state) && /^\d{4}-\d\d-[0-9a-f]{32}$/.test(b.key)) {
    const o: any = await orders().get(b.key, { type: "json" });
    if (!o) return json({ why: "none" }, 404);
    await orders().setJSON(b.key, { ...o, state: b.state, seen: Date.now() });
    return json({ ok: true });
  }
  return json({ why: "bad" }, 400);
};
export const config = { path: "/api/admin", method: ["GET", "POST"] };
