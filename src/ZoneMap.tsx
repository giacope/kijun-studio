import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapPin, Search } from "lucide-react";
import { api } from "./types";
import type { Zone } from "@kijun/checks";
export default function ZoneMap({
  onData,
  en,
  addresses,
}: {
  onData: (z: Zone | null) => void;
  en: boolean;
  addresses: { name: string }[];
}) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<maplibregl.Map | null>(null),
    marker = useRef<maplibregl.Marker | null>(null),
    [q, setQ] = useState(addresses[0]?.name || "鎌倉市御成町18-10"),
    [message, setMessage] = useState(""),
    [uses, setUses] = useState<string | null>(null),
    [pending, setPending] = useState(false);
  const run = async (s: string) => {
    setPending(true);
    setUses(null);
    try {
      const r = await api("zoning?q=" + encodeURIComponent(s));
      onData(r.zone);
      setUses(r.uses);
      map.current?.jumpTo({ center: r.point, zoom: 14 });
      marker.current?.remove();
      if (map.current)
        marker.current = new maplibregl.Marker({ color: "#345fa8" })
          .setLngLat(r.point)
          .addTo(map.current);
      setMessage(r.name + " · " + (r.zone?.A29_005 || "区域外・要確認"));
    } catch (e) {
      onData(null);
      setMessage((e as Error).message);
    } finally {
      setPending(false);
    }
  };
  useEffect(() => {
    const m = new maplibregl.Map({
      container: host.current!,
      center: [139.547134, 35.319588],
      zoom: 14,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          zones: { type: "geojson", data: "/fixtures/kamakura.geojson" },
        },
        layers: [
          {
            id: "bg",
            type: "background",
            paint: { "background-color": "#eef2ec" },
          },
          {
            id: "zones",
            type: "fill",
            source: "zones",
            paint: {
              "fill-color": [
                "match",
                ["get", "A29_004"],
                1,
                "#bad6ad",
                2,
                "#b0cea7",
                3,
                "#d6ddb1",
                4,
                "#d8ddaa",
                5,
                "#e5d6ac",
                6,
                "#ddc99f",
                8,
                "#e1c2be",
                9,
                "#dca7ac",
                10,
                "#cbc2d5",
                "#b4c9ce",
              ],
              "fill-opacity": 0.9,
            },
          },
          {
            id: "border",
            type: "line",
            source: "zones",
            paint: { "line-color": "#fff", "line-width": 1.1 },
          },
        ],
      },
    });
    map.current = m;
    m.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right",
    );
    const obs = new ResizeObserver(() => m.resize());
    obs.observe(host.current!);
    void run(q);
    return () => {
      obs.disconnect();
      marker.current?.remove();
      m.remove();
      map.current = null;
    };
  }, []);
  return (
    <div>
      <form
        className="search-field"
        onSubmit={(e) => {
          e.preventDefault();
          void run(q);
        }}
      >
        <MapPin size={16} />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          list="places"
          aria-label="住所"
          required
        />
        <datalist id="places">
          {addresses.map((a) => (
            <option key={a.name}>{a.name}</option>
          ))}
        </datalist>
        <button disabled={pending} aria-label="住所を検索">
          <Search size={16} />
        </button>
      </form>
      <div className="map-wrap">
        <div ref={host} className="map-host" />
        <span className="map-credit">国土数値情報 用途地域 · 2019</span>
      </div>
      <p className="micro">{pending ? "検索中…" : message}</p>
      {uses && (
        <details className="details">
          <summary>
            {en
              ? "Uses in this zone · Schedule II"
              : "区域別の用途制限 · 法別表第二"}
          </summary>
          <p>{uses}</p>
        </details>
      )}
      <p className="micro">
        {en
          ? "Sampled site, not a parcel determination. Other addresses use GSI search."
          : "代表点での照合です。敷地境界・前面道路・緩和は要確認。登録外の住所は国土地理院で検索します。"}
      </p>
    </div>
  );
}
