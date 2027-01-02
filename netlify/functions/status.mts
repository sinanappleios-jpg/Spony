import { json, orders } from "../../lib/shop.mjs";
export default async (_req: Request, context: any) => {
  const key = context.params.key;
  if (!/^\d{4}-\d\d-[0-9a-f]{32}$/.test(key)) return json({ why: "bad" }, 400);
  const o: any = await orders().get(key, { type: "json" });
  return o ? json({ state: o.state }) : json({ why: "none" }, 404);
};
export const config = { path: "/api/orders/:key", method: "GET" };
