import fs from "node:fs";
const zones = JSON.parse(
  fs.readFileSync(
    new URL("../public/fixtures/kamakura.geojson", import.meta.url),
  ),
);
export const addresses = [
  { name: "鎌倉市御成町18-10", point: [139.547134, 35.319588] },
  { name: "鎌倉市小町1丁目1番", point: [139.55072, 35.319115] },
  { name: "鎌倉市長谷3丁目11-2", point: [139.53392, 35.312553] },
];
// Keep the entire applicable row, including exceptions and references to other rows.
export function scheduleRow(body, zone) {
  if (!zone) return null;
  const rows = body.split(
    /(?=（[いろはにほへとちりぬるをわか]）(?:[^（）項]{2,16}地域内|用途地域の指定のない区域))/u,
  );
  return rows.find((s) => s.slice(3).startsWith(zone + "内")) || null;
}
function inside([x, y], r) {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i],
      [c, d] = r[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
export function lookup(point) {
  return zones.features
    .filter((f) =>
      (f.geometry.type === "MultiPolygon"
        ? f.geometry.coordinates
        : [f.geometry.coordinates]
      ).some(
        (r) => inside(point, r[0]) && !r.slice(1).some((h) => inside(point, h)),
      ),
    )
    .map((f) => f.properties);
}
export async function geocode(q) {
  const normalize = (s) => s.normalize("NFKC").replace(/[\s　]/g, "");
  let item = addresses.find((a) => normalize(a.name) === normalize(q));
  if (!item) {
    const r = await fetch(
      "https://msearch.gsi.go.jp/address-search/AddressSearch?" +
        new URLSearchParams({ q }),
      { signal: AbortSignal.timeout(8000) },
    );
    if (!r.ok) throw Error("国土地理院の住所検索に接続できません");
    const j = await r.json();
    const f = j.find((f) => f.properties?.title?.includes("鎌倉市"));
    if (!f) return null;
    item = { name: f.properties.title, point: f.geometry.coordinates };
  }
  const found = lookup(item.point);
  return {
    ...item,
    zone: found.length === 1 ? found[0] : null,
    overlap: found.length > 1,
  };
}
