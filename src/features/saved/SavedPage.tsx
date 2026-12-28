import { useMemo } from "react";
import type { Category, Place, Song } from "../../types";
import { FooterLinks } from "../../components/AboutPage";
import { useFavorites } from "../../lib/favorites";
import { useTrip } from "../../lib/trip";
import { useVisited } from "../../lib/visited";
import { usePageMeta } from "../../lib/pageMeta";
import { formatDate, plural } from "../../lib/format";
import { routeOrder } from "../../lib/geo";
import { go, googleRouteUrl } from "../../lib/nav";
import { confirmAsk, toastAction } from "../../lib/ui";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { PageHeader } from "../../ui/PageHeader";
import { Segmented } from "../../ui/Segmented";
import { EmptyState, Skeleton } from "../../ui/States";
import { PlaceCard } from "../places/PlaceCard";
import "../places/places.css";
import "./saved.css";

type Tab = "places" | "trip" | "visited";

interface Props {
  tab: string | null;   // from the address: #/saved?tab=trip
  regionName: string;
  categories: Category[];
  places: Place[];
  songs: Song[];
  ready: boolean;       // the region's places have arrived; until then "nothing saved" would be a guess
}

/** Everything this person has kept, in one tab: hearted places and songs, the trip they are planning, and where they have been. */
export function SavedPage({ tab: wanted, regionName, categories, places, songs, ready }: Props) {
  usePageMeta("Saved places and trip", "Your saved places, the trip you are planning and the places you have visited. Kept on this device only.");
  const tab: Tab = wanted === "trip" || wanted === "visited" ? wanted : "places";
  const favs = useFavorites("place"), favSongs = useFavorites("song");
  const trip = useTrip();
  const mine = useVisited();
  const catById = useMemo(() => Object.fromEntries(categories.map(c => [c.id, c])), [categories]);

  const saved = places.filter(p => favs.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  const stops = useMemo(() => routeOrder(places.filter(p => trip.ids.includes(p.id)).sort((a, b) => trip.ids.indexOf(a.id) - trip.ids.indexOf(b.id))), [places, trip.ids]);
  const been = places.filter(p => mine.has(p.id)).sort((a, b) => (mine.when(b.id) ?? "").localeCompare(mine.when(a.id) ?? "") || a.name.localeCompare(b.name));
  const savedSongs = songs.filter(s => favSongs.has(s.id));

  // Saved things are kept for every region, but only the chosen region's places are loaded: say so instead of hiding the rest.
  const elsewhere = { places: favs.count - saved.length, trip: trip.count - stops.length, visited: mine.count - been.length }[tab];
  const list = { places: saved, trip: stops, visited: been }[tab];

  const toggleFav = (p: Place) => {
    const was = favs.has(p.id);
    favs.toggle(p.id);
    if (was) toastAction(`Removed "${p.name}" from saved`, "Undo", () => favs.toggle(p.id));
  };
  const browse = { label: "Find places", onClick: () => go("#/places") };

  return (
    <div className="page saved">
      <PageHeader title="Saved" sub="Kept on this device only" />
      <Segmented<Tab> label="Saved lists" value={tab} onChange={t => go(t === "places" ? "#/saved" : `#/saved?tab=${t}`)}
        options={[{ id: "places", label: "Saved" }, { id: "trip", label: "My trip" }, { id: "visited", label: "Visited" }]} />

      {!ready ? <Skeleton rows={4} label="Loading saved places" /> : (
        <>
          {tab === "trip" && stops.length > 0 && (
            <div className="sv-trip">
              <p><strong>{plural(stops.length, "stop")}</strong>, nearest next. The map shows distance and driving time.</p>
              <div className="sv-actions">
                <Button variant="primary" icon="map" onClick={() => go("#/places?trip=1")}>See on map</Button>
                <a className="btn" href={googleRouteUrl(stops)} target="_blank" rel="noopener"><Icon name="directions" size={18} /> Google Maps</a>
              </div>
            </div>
          )}
          {list.length > 0 && (
            <ul className="pl-list">
              {list.map((p, i) => (
                <PlaceCard key={p.id} place={p} category={catById[p.category]} active={false} visited={mine.has(p.id)} favorite={favs.has(p.id)}
                  stop={tab === "trip" ? i + 1 : undefined} note={tab === "visited" && mine.when(p.id) ? `Visited ${formatDate(mine.when(p.id)!)}` : undefined}
                  onOpen={() => go(`#/places/${encodeURIComponent(p.id)}`)} onToggleFavorite={() => toggleFav(p)} />
              ))}
            </ul>
          )}
          {tab === "trip" && stops.length > 0 && (
            <Button variant="ghost" icon="trash" onClick={async () => { if (await confirmAsk(`Remove all ${plural(trip.count, "stop")} from your trip?`, { yes: "Clear trip", danger: true })) trip.clear(); }}>Clear trip</Button>
          )}
          {tab === "places" && savedSongs.length > 0 && (
            <section className="sv-songs" aria-labelledby="sv-songs-h">
              <h2 id="sv-songs-h">Songs</h2>
              <ul>
                {savedSongs.map(s => (
                  <li key={s.id}><a href={`#/music/${encodeURIComponent(s.id)}`}><Icon name="music" size={20} /><span>{s.title}{s.artist && <small>{s.artist}</small>}</span><Icon name="chevron" size={18} /></a></li>
                ))}
              </ul>
            </section>
          )}
          {list.length === 0 && !(tab === "places" && savedSongs.length > 0) && (
            tab === "trip" ? <EmptyState title="Plan a day out" hint="Open a place and tap Trip. Your stops appear here in a sensible driving order." action={browse} />
              : tab === "visited" ? <EmptyState title="Nowhere ticked off yet" hint="Open a place you have been to and tap Visited." action={browse} />
              : <EmptyState title="Nothing saved yet" hint="Tap the heart on any place or song to keep it here." action={browse} />
          )}
          {elsewhere > 0 && <p className="ph-sub sv-else">{`${elsewhere} more outside ${regionName}. Change region to see ${elsewhere === 1 ? "it" : "them"}.`}</p>}
        </>
      )}
      <FooterLinks />
    </div>
  );
}
