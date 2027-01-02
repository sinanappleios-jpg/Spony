import { body, json, login, setup } from "../../lib/shop.mjs";
export default async (req: Request) => {
  const b = await body(req);
  if (!b) return json({ why: "bad" }, 400);
  return b.code ? setup(b.code, b.password) : login(b.password);
};
export const config = { path: "/api/login", method: "POST", rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 5 } };
