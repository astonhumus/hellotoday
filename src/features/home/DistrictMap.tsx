import { useEffect, useMemo, useState } from "react";
import { loadJson } from "../../lib/data";
import { go } from "../../lib/nav";
import { plural } from "../../lib/format";
import type { Category, Place } from "../../types";

type Ring = [number, number][];
interface District { properties: { name: string }; geometry: { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] } }

const W = 360; // drawing width; the height follows the region's own shape
const LABEL_CHAR = 6; // roughly how wide one letter of a label is, to decide whether a name fits its district

const link = (d: string) => `#/places?district=${encodeURIComponent(d)}`;

/**
 * The region drawn from its own district borders, with a dot for every place. Tapping a district opens its places.
 * The buttons below do the same job for small districts, keyboards and screen readers, so the drawing itself is hidden from those.
 * Regions without a districts file show only the buttons (or nothing, when no place has a district).
 */
export function DistrictMap({ stateId, stateName, places, categories }: { stateId: string; stateName: string; places: Place[]; categories: Category[] }) {
  const [shapes, setShapes] = useState<{ id: string; list: District[] } | null>(null);
  useEffect(() => {
    let live = true;
    loadJson<{ features: District[] }>(`${stateId}/districts.json`).then(g => { if (live) setShapes({ id: stateId, list: g.features }); }).catch(() => { /* no borders for this region */ });
    return () => { live = false; };
  }, [stateId]);

  const drawn = useMemo(() => {
    if (shapes?.id !== stateId || !shapes.list.length) return null;
    const polys = shapes.list.map(f => ({ name: f.properties.name, rings: f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates.flat() }));
    let west = 180, east = -180, south = 90, north = -90;
    for (const p of polys) for (const r of p.rings) for (const [x, y] of r) { west = Math.min(west, x); east = Math.max(east, x); south = Math.min(south, y); north = Math.max(north, y); }
    const squash = Math.cos((((south + north) / 2) * Math.PI) / 180); // a degree of longitude is shorter than one of latitude
    const scale = (W - 8) / ((east - west) * squash);
    const at = (lng: number, lat: number): [number, number] => [4 + (lng - west) * squash * scale, 4 + (north - lat) * scale];
    const districts = polys.map(p => {
      let l = W, r = 0, t = Infinity, b = 0;
      const d = p.rings.map(ring => "M" + ring.map(([x, y]) => {
        const [px, py] = at(x, y);
        l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py);
        return `${px.toFixed(1)} ${py.toFixed(1)}`;
      }).join("L") + "Z").join("");
      return { name: p.name, d, x: (l + r) / 2, y: (t + b) / 2, fits: r - l > p.name.length * LABEL_CHAR + 14 };
    });
    return { districts, at, height: Math.ceil((north - south) * scale + 8), box: { west, east, south, north } };
  }, [shapes, stateId]);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    places.forEach(p => { if (p.district) m[p.district] = (m[p.district] ?? 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [places]);
  const color = useMemo(() => Object.fromEntries(categories.map(c => [c.id, c.color])), [categories]);

  if (!counts.length) return null;
  const has = new Set(counts.map(([d]) => d));
  return (
    <section className="dm" aria-labelledby="h-dist">
      <h2 id="h-dist" className="home-h">{stateName} by district</h2>
      {drawn && (
        <svg className="dm-map" viewBox={`0 0 ${W} ${drawn.height}`} aria-hidden="true" focusable="false">
          {drawn.districts.map(d => (
            <path key={d.name} className={"dm-area" + (has.has(d.name) ? "" : " none")} d={d.d} onClick={has.has(d.name) ? () => go(link(d.name)) : undefined} />
          ))}
          <g className="dm-dots">
            {places.filter(p => p.lng > drawn.box.west && p.lng < drawn.box.east && p.lat > drawn.box.south && p.lat < drawn.box.north).map(p => {
              const [x, y] = drawn.at(p.lng, p.lat);
              return <circle key={p.id} cx={x} cy={y} r="2.6" style={{ fill: color[p.category] }} />;
            })}
          </g>
          {drawn.districts.filter(d => d.fits).map(d => <text key={d.name} className="dm-label" x={d.x} y={d.y}>{d.name}</text>)}
        </svg>
      )}
      <ul className="dm-list">
        {counts.map(([d, n]) => <li key={d}><a className="chip" href={link(d)} aria-label={`${d}, ${plural(n, "place")}`}>{d} <span className="chip-n">{n}</span></a></li>)}
      </ul>
    </section>
  );
}
