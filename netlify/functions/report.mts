// GET /api/report/:vin -> one JSON report: specs, recalls, auction/damage records.
// Secrets: APIBARA_KEY and/or APIFY_TOKEN. With neither, auction.state is "off".
const AUCTION = "https://apibara.tech/api/v1/vehicle-auction/vehicles";

async function getJson(url: string, headers: Record<string, string> = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function specs(vin: string) {
  const j = await getJson(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`);
  const d = j?.Results?.[0];
  if (!d?.Make) return null;
  return {
    make: d.Make, model: d.Model, year: d.ModelYear, trim: d.Trim, body: d.BodyClass,
    cylinders: d.EngineCylinders, liters: d.DisplacementL, hp: d.EngineHP, fuel: d.FuelTypePrimary,
    drive: d.DriveType, gearbox: d.TransmissionStyle, country: d.PlantCountry,
  };
}

async function recalls(s: any) {
  if (!s?.make || !s.model || !s.year) return null;
  const q = new URLSearchParams({ make: s.make, model: s.model, modelYear: s.year });
  const j = await getJson(`https://api.nhtsa.gov/recalls/recallsByVehicle?${q}`);
  return (j?.results ?? []).map((r: any) => ({
    id: r.NHTSACampaignNumber, part: r.Component, date: r.ReportReceivedDate, parkIt: !!r.parkIt,
  }));
}

// The API describes media loosely, so take the largest https image from every entry it returns.
const BIG = ["full", "high", "hd", "original", "large", "url", "src", "image", "photo", "medium", "thumbnail", "thumb", "small"];
const isImage = (u: any) => typeof u === "string" && /^https:\/\//.test(u) && !/\.(mp4|webm|mov|m3u8|html?)(\?|$)/i.test(u);

function biggest(x: any): string | null {
  if (isImage(x)) return x;
  if (!x || typeof x !== "object" || /video|360/i.test(String(x.type ?? x.kind ?? ""))) return null;
  const keys = Object.keys(x).filter((k) => !/video|360|link|page/i.test(k));
  const rank = (k: string) => { const i = BIG.findIndex((b) => k.toLowerCase().includes(b)); return i < 0 ? 99 : i; };
  for (const k of keys.sort((a, b) => rank(a) - rank(b))) {
    if (isImage(x[k])) return x[k];
    if (x[k] && typeof x[k] === "object" && !Array.isArray(x[k])) { const u = biggest(x[k]); if (u) return u; }
  }
  return null;
}

function pictures(v: any): string[] {
  const m = v.media ?? {};
  const lists = [m.photos, m.items, m.images, m.full, m.high, v.images, v.photos, m.thumbs, m.thumbnails];
  const all = lists.filter(Array.isArray).map((l: any[]) => [...new Set(l.map(biggest).filter(Boolean))] as string[]);
  const most = Math.max(0, ...all.map((l) => l.length));
  return (all.find((l) => l.length === most) ?? []).slice(0, 60);
}

function record(v: any) {
  const c = v.condition ?? {};
  return {
    auction: v.platform ?? null,
    lot: v.lot_number ?? null,
    date: v.auction?.auction_at ?? v.added_at ?? null,
    status: v.auction?.outcome_status ?? v.auction?.state ?? null,
    damage: c.primary_damage ?? v.damage ?? null,
    damage2: c.secondary_damage ?? null,
    miles: v.odometer?.mi ?? null,
    color: v.color ?? v.details?.color ?? null,
    title: v.sale_document?.name ?? null,
    price: v.pricing?.sale_price_usd ?? v.pricing?.last_sold_price_usd ?? null,
    photos: pictures(v),
  };
}

type Found = { records: any[]; partial: boolean };

async function apibara(vin: string, key: string): Promise<Found> {
  const h = { "X-API-Key": key, accept: "application/json" };
  const [now, old] = await Promise.allSettled([
    getJson(`${AUCTION}/${vin}`, h),
    getJson(`${AUCTION}/${vin}/history`, h),
  ]);
  const raw: any[] = [];
  if (now.status === "fulfilled" && now.value?.data) raw.push(now.value.data);
  if (old.status === "fulfilled" && Array.isArray(old.value?.data)) raw.push(...old.value.data);
  return {
    records: raw.filter((v) => String(v.vin ?? "").toUpperCase() === vin).map(record),
    partial: now.status === "rejected" || old.status === "rejected",
  };
}

const pick = (o: any, ...keys: string[]) => keys.map((k) => o?.[k]).find((v) => v != null && v !== "") ?? null;

// Second source. Its docs show shortened examples, so field names are read tolerantly
// and "no sales" is trusted only when the count is an explicit 0.
async function apify(vin: string, token: string): Promise<Found> {
  const r = await fetch("https://api.apify.com/v2/acts/donzely~vin-auction-history-report/run-sync-get-dataset-items", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ vins: [vin], includePhotos: true, includeComplaints: "none", includeSafetyRating: false }),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const row = (await r.json())?.[0];
  if (!row || String(row.vin ?? "").toUpperCase() !== vin) throw new Error("no row");
  const sales = [row.lastSale, ...(Array.isArray(row.saleHistory) ? row.saleHistory : [])].filter(Boolean);
  if (!sales.length && row.auctionSalesCount !== 0) throw new Error("unclear result");
  const photos = (Array.isArray(row.photos) ? row.photos : []).filter((u: any) => /^https:\/\//.test(u)).slice(0, 60);
  return {
    partial: false,
    records: sales.map((x: any, i: number) => ({
      auction: String(pick(x, "auction") ?? "").toLowerCase() || null,
      lot: pick(x, "lotNumber"), date: pick(x, "date", "saleDate"), status: pick(x, "status"),
      damage: pick(x, "primaryDamage", "damage"), damage2: pick(x, "secondaryDamage"),
      miles: pick(x, "odometer", "odometerMiles", "odometerMi"), title: pick(x, "titleType", "title"),
      price: pick(x, "priceUsd", "price"), photos: i === 0 && row.lastSale ? photos : [],
    })),
  };
}

async function auctions(vin: string) {
  const all: [string, string, (v: string, k: string) => Promise<Found>][] = [
    ["Apibara", "APIBARA_KEY", apibara], ["Apify", "APIFY_TOKEN", apify],
  ];
  const on = all.map(([name, env, run]) => ({ name, run, key: Netlify.env.get(env) })).filter((x) => x.key);
  if (!on.length) return { state: "off", partial: false, records: [], sources: [] };
  const got = await Promise.allSettled(on.map((x) => x.run(vin, x.key!)));
  const sources = got.map((g, i) => {
    if (g.status === "rejected") console.error(on[i].name, g.reason?.message);
    return { name: on[i].name, ok: g.status === "fulfilled" && !g.value.partial };
  });
  // One sale can come from both sources: keep one entry per lot, filling its gaps.
  const merged = new Map<string, any>();
  for (const g of got) if (g.status === "fulfilled") for (const r of g.value.records) {
    const k = `${r.auction}|${r.lot}|${String(r.date).slice(0, 10)}`, old = merged.get(k);
    if (!old) merged.set(k, { ...r });
    else for (const f in r) if (old[f] == null || (f === "photos" && !old[f].length)) old[f] = r[f];
  }
  const records = [...merged.values()].sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
  const partial = sources.some((x) => !x.ok);
  // A failed lookup must never read as "no damage found".
  return { state: records.length ? "found" : partial ? "error" : "none", partial, records, sources };
}

export default async (_req: Request, context: any) => {
  const vin = String(context.params.vin ?? "").toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return Response.json({ error: "bad_vin" }, { status: 400 });
  const [s, auction] = await Promise.all([specs(vin).catch(() => null), auctions(vin)]);
  const rec = await recalls(s).catch(() => null);
  const keep = s && !auction.partial && (auction.state === "found" || auction.state === "none");
  return Response.json({ vin, specs: s, recalls: rec, auction }, {
    headers: {
      "cache-control": "no-store",
      // Same VIN again within a day does not spend another paid request.
      ...(keep ? { "netlify-cdn-cache-control": "public, durable, max-age=86400" } : {}),
    },
  });
};

export const config = {
  path: "/api/report/:vin",
  method: "GET",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 10 },
};
