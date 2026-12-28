import { useState } from "react";
import type { Category, Place } from "../../types";
import { formatCoords } from "../../lib/coords";
import { appleMapsUrl, googleDirectionsUrl } from "../../lib/nav";
import { formatDistance } from "../../lib/prefs";
import { formatMinutes, useRoadRoute } from "../../lib/roads";
import { useAddress } from "../../lib/address";
import { formatDate, safeHttps } from "../../lib/format";
import { notify } from "../../lib/ui";
import { canSuggest, openSuggest } from "../../lib/suggest";
import { reportLink } from "../../components/AboutPage";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { Menu } from "../../ui/Menu";

interface Props {
  place: Place;
  category?: Category;
  shareUrl: string;           // the address that opens this place (with its region), so a shared link works for anyone
  visited: boolean;
  favorite: boolean;
  onToggleFavorite: () => void;
  inTrip: boolean;
  onToggleTrip: () => void;
  visitedOn?: string;
  onToggleVisited: () => void;
  admin: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onClosure?: () => void;     // admin / contributor: close, archive or reopen
  onToggleFeatured?: () => void; // admin / contributor: show it on the home page, or stop
  distanceKm?: number;        // straight-line distance from the visitor's GPS position, once known
  from?: { lat: number; lng: number }; // the visitor's GPS position, for the road distance
  onLocate?: () => void;      // ask for the position (or measure again)
  locating?: boolean;
}

/** Everything about one place, with the actions people actually want: directions, call, website, mark as visited. */
export function PlaceDetails({ place: p, category: c, shareUrl, visited, favorite, onToggleFavorite, inTrip, onToggleTrip, visitedOn, onToggleVisited, admin, canDelete, onEdit, onDelete, onClosure, onToggleFeatured, distanceKm, from, onLocate, locating }: Props) {
  const [copied, setCopied] = useState(false);
  const [brokenPhoto, setBrokenPhoto] = useState(false);
  // The saved address, or (for places saved without one) the address OpenStreetMap gives for the spot.
  const { address, looked } = useAddress(p.lat, p.lng, p.address);
  const { route: road, loading: roadLoading } = useRoadRoute(from ? [from, { lat: p.lat, lng: p.lng }] : null);
  const coords = formatCoords(p.lat, p.lng);
  const copy = () => navigator.clipboard?.writeText(coords).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  const apple = /iphone|ipad|ipod|macintosh/i.test(navigator.userAgent); // the Apple Maps link only helps on Apple devices
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: p.name, text: `${p.name}${p.district ? `, ${p.district}` : ""}`, url: shareUrl });
      else { await navigator.clipboard.writeText(shareUrl); void notify("Link copied."); }
    } catch { /* the share sheet was closed */ }
  };
  const report = canSuggest ? "" : reportLink(`Problem with place: ${p.name} (${shareUrl})`);
  const web = p.website && /^https?:\/\//i.test(p.website) ? p.website : "";
  const photo = safeHttps(p.photo);
  const facts = [
    { icon: "hours", label: "Hours", text: p.hours },
    { icon: "ticket", label: "Entry / price", text: p.fee },
    { icon: "calendar", label: "Best time to visit", text: p.season }
  ].filter(f => f.text);

  return (
    <div className="pd">
      {photo && !brokenPhoto && (
        <img className="pd-photo" src={photo} alt={`${p.name}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBrokenPhoto(true)} />
      )}
      {p.closure && (
        <div className={"pd-closed " + p.closure} role="status">
          <Icon name={p.closure === "temporary" ? "clock" : "circle-x"} size={20} />
          <div>
            <strong>{p.closure === "temporary" ? "Temporarily closed" : "Permanently closed"}</strong>
            {p.closedOn && <small> since {formatDate(p.closedOn)}</small>}
            {p.closureNote && <p>{p.closureNote}</p>}
            {p.closure === "permanent" && <p>Archived: visitors can't see this place. Only admins and contributors can.</p>}
          </div>
        </div>
      )}
      <p className="pd-kind">
        <span className="pd-tag" style={c?.color ? { "--cat": c.color } as React.CSSProperties : undefined}><Icon name={c?.icon ?? "pin"} size={16} /> {c?.label ?? p.category}</span>
        {p.district && <span>{p.district}</span>}
        {p.featured && <span className="pd-tag featured"><Icon name="star" size={14} /> Featured</span>}
      </p>
      {p.desc && <p className="pd-desc">{p.desc}</p>}

      <div className="pd-main">
        <a className="btn primary" href={googleDirectionsUrl(p.lat, p.lng)} target="_blank" rel="noopener"><Icon name="directions" size={18} /> Directions</a>
        <Button className={"fav-btn" + (favorite ? " on" : "")} icon="heart" aria-pressed={favorite} aria-label={favorite ? "Remove from saved" : "Save this place"} onClick={onToggleFavorite}>{favorite ? "Saved" : "Save"}</Button>
      </div>
      <div className="pd-quick">
        <button type="button" className={inTrip ? "on" : ""} aria-pressed={inTrip} aria-label={inTrip ? "Remove from my trip" : "Add to my trip"} onClick={onToggleTrip}><Icon name="route" size={22} />{inTrip ? "In trip" : "Trip"}</button>
        <button type="button" className={visited ? "on" : ""} aria-pressed={visited} aria-label={visited ? "Unmark as visited" : "Mark as visited"} onClick={onToggleVisited}><Icon name="check" size={22} />Visited</button>
        {p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={22} />Call</a>}
        <button type="button" onClick={share}><Icon name="share" size={22} />Share</button>
      </div>

      {p.notes && <p className="pd-note">{p.notes}</p>}
      {facts.length > 0 && (
        <dl className="pd-facts">
          {facts.map(f => (
            <div key={f.label}><dt><Icon name={f.icon} size={16} /> {f.label}</dt><dd>{f.text}</dd></div>
          ))}
        </dl>
      )}
      <ul className="pd-info">
        {onLocate && (
          <li aria-live="polite"><Icon name="locate" />
            <span className="pd-dist-text">
              {road
                ? <><strong>{formatDistance(road.km)} by road</strong><small>About {formatMinutes(road.minutes)} by car, without traffic</small></>
                : distanceKm != null
                ? <><strong>{formatDistance(distanceKm)} away</strong><small>{roadLoading ? "In a straight line. Finding the road distance…" : "In a straight line. Use Directions for the route."}</small></>
                : <><strong>How far is it?</strong><small>Uses your location to look up the road distance</small></>}
            </span>
            <button type="button" className="link" onClick={onLocate} disabled={locating}>{locating ? "Locating…" : distanceKm != null ? "Update" : "Check"}</button>
          </li>
        )}
        <li><Icon name="pin" />
          <span>{address ?? (looked ? "Address not available" : "Finding the address…")}{!p.address && address && <small>Address from OpenStreetMap</small>}{p.approx && <small>The location is approximate</small>}</span>
        </li>
        {p.phone && <li><Icon name="phone" /><a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a></li>}
        {web && <li><Icon name="globe" /><a href={web} target="_blank" rel="noopener">{web.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</a></li>}
        <li><Icon name="map" /><span className="pd-coords">{coords}</span>
          <button type="button" className="link" onClick={copy}>{copied ? "Copied" : "Copy"}</button></li>
        {apple && <li><Icon name="directions" /><a href={appleMapsUrl(p.lat, p.lng, p.name)} target="_blank" rel="noopener">Open in Apple Maps</a></li>}
        {canSuggest && <li><Icon name="flag" /><button type="button" className="link pd-report" onClick={() => openSuggest({ kind: "problem", about: p.name, link: shareUrl })}>Report a problem or suggest a correction</button></li>}
        {report && <li><Icon name="flag" /><a href={report}>Report a problem with this place</a></li>}
      </ul>
      {(visitedOn || p.visited) && <p className="pd-meta">{[visitedOn && `You visited on ${formatDate(visitedOn)}.`, p.visited && `Details last checked on ${formatDate(p.visited)}.`].filter(Boolean).join(" ")}</p>}

      {admin && (
        <div className="pd-admin">
          <Button icon="edit" onClick={onEdit}>Edit place</Button>
          {onToggleFeatured && (
            <Button icon="star" className={p.featured ? "on" : ""} aria-pressed={!!p.featured} onClick={onToggleFeatured}
              title={p.featured ? "Stop showing it on the home page" : "Show it under Featured places on the home page"}>
              {p.featured ? "Featured on home" : "Feature on home"}
            </Button>
          )}
          {(onClosure || canDelete) && <Menu label="More admin actions" items={[
            ...(onClosure ? [{ label: p.closure ? "Change closure or reopen" : "Mark closed or archive", icon: "clock" as const, onClick: onClosure }] : []),
            ...(canDelete ? [{ label: "Delete place", icon: "trash" as const, danger: true, onClick: onDelete }] : [])
          ]} />}
        </div>
      )}
    </div>
  );
}
