import { isOpen, json } from "../../lib/shop.mjs";
export default async () => json({ open: await isOpen() });
export const config = { path: "/api/shop", method: "GET" };
