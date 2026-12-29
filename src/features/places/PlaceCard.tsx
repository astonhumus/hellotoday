import { useEffect, useRef, useState } from "react";
import type { Category, Place } from "../../types";
import { Icon } from "../../ui/Icon";
import { formatDistance } from "../../lib/prefs";
import { safeHttps } from "../../lib/format";

interface Props {
  place: Place;
  category?: Category;
  active: boolean;
  visited: boolean;
  favorite: boolean;
  distanceKm?: number;
  region?: string;            // shown after the category when places from several regions are listed together
  stop?: number;              // position in "My trip" (1, 2, 3 …)
  note?: string;              // replaces the description, e.g. "Visited 3 May"
  onOpen: () => void;
  onToggleFavorite: () => void;
}

/** One row in the list: category badge (or picture), name, where, a short description, and a heart to save it. A tick on the badge means "visited"; ticking is done on the place itself. */
export function PlaceCard({ place: p, category: c, active, visited, favorite, distanceKm, region, stop, note, onOpen, onToggleFavorite }: Props) {
  const ref = useRef<HTMLLIElement>(null);
  const [broken, setBroken] = useState(false);
  const photo = safeHttps(p.photo);
  // Tapping a pin on the map brings its row into view in the list.
  useEffect(() => { if (active) ref.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [active]);
  return (
    <li ref={ref} className={"pc" + (active ? " active" : "")}>
      {/* No aria-label here: the button is read out as its content (name, category, district, distance, closed), not just the name */}
      <button type="button" className="pc-main" onClick={onOpen} aria-current={active ? "true" : undefined}>
        <span className="pc-icon" aria-hidden="true" style={c?.color ? { "--cat": c.color } as React.CSSProperties : undefined}>
          {photo && !broken ? <img src={photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : <Icon name={c?.icon ?? "pin"} size={22} />}
          {stop != null ? <span className="pc-stop">{stop}</span> : visited && <span className="pc-stop"><Icon name="check" size={12} /></span>}
        </span>
        <span className="pc-text">
          <span className="pc-name">{p.name}{p.featured && <span className="pc-feat" title="Featured on the home page"><Icon name="star" size={14} /><span className="sr-only"> (featured)</span></span>}{visited && <span className="sr-only"> (visited)</span>}</span>
          <span className="pc-meta">{c?.label ?? p.category}{p.district ? ` · ${p.district}` : ""}{region ? ` · ${region}` : ""}{p.approx ? " · approx." : ""}{distanceKm != null ? ` · ${`${formatDistance(distanceKm)} away`.replace(/ /g, "\u00a0")}` : ""}</span>
          {(note || p.desc) && <span className="pc-desc">{note ?? p.desc}</span>}
          {p.closure && (
            <span className={"badge closed " + p.closure}><Icon name={p.closure === "temporary" ? "clock" : "circle-x"} size={14} /> {p.closure === "temporary" ? "Temporarily closed" : "Archived: permanently closed"}</span>
          )}
          {p.status && p.status !== "approved" && (
            <span className={"badge " + p.status}><Icon name={p.status === "pending" ? "clock" : "circle-x"} size={14} /> {p.status === "pending" ? "Waiting for approval" : `Rejected${p.reviewNote ? ": " + p.reviewNote : ""}`}</span>
          )}
        </span>
      </button>
      <button type="button" className={"pc-fav" + (favorite ? " on" : "")} aria-pressed={favorite}
        aria-label={favorite ? `Remove ${p.name} from saved` : `Save ${p.name}`} onClick={onToggleFavorite}>
        <Icon name="heart" size={22} />
      </button>
    </li>
  );
}
