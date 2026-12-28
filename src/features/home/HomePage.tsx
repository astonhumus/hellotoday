import { useMemo, useState } from "react";
import type { Category, Place, StateInfo } from "../../types";
import { FooterLinks } from "../../components/AboutPage";
import { Icon } from "../../ui/Icon";
import { usePageMeta } from "../../lib/pageMeta";
import { go } from "../../lib/nav";
import { plural, safeHttps } from "../../lib/format";
import { DistrictMap } from "./DistrictMap";
import "./home.css";

const TILE_LIMIT = 6; // more categories than this: the rest sit behind "See all"
const FEATURED = 12;

interface Props {
  state?: StateInfo;   // undefined while the first data loads: the page shows placeholders so nothing jumps
  categories: Category[];
  places: Place[];
  canEdit?: boolean;   // admin or contributor: may choose the featured places
  synced?: boolean;    // the places list is the final one (not the bundled copy shown while the database answers)
}

// Only the places an admin or contributor chose to feature (nothing is picked automatically): those with a picture first, then by name.
function pickFeatured(places: Place[]): Place[] {
  return places
    .filter(p => p.featured && !p.closure && (p.status ?? "approved") === "approved")
    .sort((a, b) => (safeHttps(a.photo) ? 0 : 1) - (safeHttps(b.photo) ? 0 : 1) || a.name.localeCompare(b.name))
    .slice(0, FEATURED);
}

/** The front door, for someone deciding where to go: search, what kind of place, what is close, and which district. Everything links into Places with a filter. */
export function HomePage({ state, categories, places, canEdit = false, synced = true }: Props) {
  const name = state?.name ?? "";
  usePageMeta(name ? `Explore ${name}: places to visit, eat and stay` : "Explore Hack: places to visit, eat and stay",
    `Tourist sites, picnic spots, snacks, hotels and resorts across ${name || "India"} on a map, plus song lyrics and a trip packing checklist. Works offline.`);
  const [q, setQ] = useState("");
  const [allTiles, setAllTiles] = useState(false);
  const shownCats = allTiles || categories.length <= TILE_LIMIT + 1 ? categories : categories.slice(0, TILE_LIMIT);
  const counts: Record<string, number> = {};
  places.forEach(p => { counts[p.category] = (counts[p.category] ?? 0) + 1; });
  const catById = useMemo(() => Object.fromEntries(categories.map(c => [c.id, c])), [categories]);
  const featured = useMemo(() => pickFeatured(places), [places]);

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    go(`#/places${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
  };

  return (
    <div className="page home">
      <section className="hero">
        <h1 className="hero-title">{name ? `Where to in ${name}?` : "Where to?"}</h1>
        <form className="search-field hero-search" onSubmit={search} role="search">
          <Icon name="search" size={20} />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search places or areas" aria-label="Search places or areas" enterKeyHint="search" />
          {q.trim() && <button type="submit" className="btn primary">Search</button>}
        </form>
      </section>

      <section aria-labelledby="h-cat">
        <h2 id="h-cat" className="sr-only">Browse by category</h2>
        <div className="tiles">
          {categories.length === 0 && [0, 1, 2, 3, 4].map(i => <span key={i} className="tile skel" aria-hidden="true" />)}
          {shownCats.map(c => (
            <a key={c.id} className="tile" href={`#/places?cat=${c.id}`} style={{ "--cat": c.color } as React.CSSProperties}>
              <span className="tile-icon" aria-hidden="true"><Icon name={c.icon} size={24} /></span>
              <span className="tile-label">{c.label}</span>
              <span className="tile-count">{counts[c.id] ? <>{counts[c.id]}<span className="sr-only"> places</span></> : null}</span>
            </a>
          ))}
          {shownCats.length < categories.length && (
            <button type="button" className="tile tile-more" onClick={() => setAllTiles(true)}>
              <span className="tile-icon" aria-hidden="true"><Icon name="plus" size={22} /></span>
              <span className="tile-label">See all {categories.length}</span>
            </button>
          )}
        </div>
        <a className="near" href="#/places?near=1"><Icon name="locate" size={20} /> Show what's near me</a>
      </section>

      {/* Members see how to fill an empty row; visitors simply don't see the section until something is featured */}
      {featured.length === 0 && canEdit && synced && places.length > 0 && (
        <section aria-labelledby="h-feat" className="feat-empty">
          <h2 id="h-feat" className="home-h">Featured places</h2>
          <div className="feat-hint">
            <span className="rc-icon" aria-hidden="true"><Icon name="star" size={22} /></span>
            <div>
              <strong>Nothing featured yet</strong>
              <p>Open a place and tap <b>Feature on home</b>, or tick “Feature on the home page” when adding one. Visitors see this row only once something is featured.</p>
              <a className="btn" href="#/places">Choose places</a>
            </div>
          </div>
        </section>
      )}
      {featured.length > 0 && (
        <section aria-labelledby="h-feat">
          <div className="home-h-row">
            <h2 id="h-feat" className="home-h">Featured places</h2>
            {canEdit && <a className="link" href="#/places">Change</a>}
          </div>
          <ul className="featured">
            {featured.map(p => {
              const c = catById[p.category], photo = safeHttps(p.photo);
              return (
                <li key={p.id}>
                  <a className="feat-card" href={`#/places/${encodeURIComponent(p.id)}`} style={{ "--cat": c?.color } as React.CSSProperties}>
                    <span className="feat-pic" aria-hidden="true">
                      {photo ? <img src={photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={e => { e.currentTarget.remove(); }} /> : null}
                      <Icon name={c?.icon ?? "pin"} size={28} />
                    </span>
                    <span className="feat-name">{p.name}</span>
                    <span className="feat-meta">{[c?.label, p.district].filter(Boolean).join(" · ")}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {state && <DistrictMap stateId={state.id} stateName={name} places={places} categories={categories} />}

      <a className="row-card" href="#/regions">
        <span className="rc-icon"><Icon name="globe" size={22} /></span>
        <span className="rc-text"><strong>Going somewhere else?</strong><span>Browse other states and countries</span></span>
        <Icon name="chevron" size={20} />
      </a>

      <FooterLinks />
    </div>
  );
}
