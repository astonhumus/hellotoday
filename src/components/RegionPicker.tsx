import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CountryInfo, StateInfo } from "../types";
import { loadJson } from "../lib/data";
import { kindName } from "../lib/format";
import { IconButton } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { SearchField } from "../ui/SearchField";
import { EmptyState, Skeleton } from "../ui/States";

interface Props {
  countries: CountryInfo[];
  country: CountryInfo | undefined;
  state: StateInfo | undefined;
  onChoose: (countryId: string, regionId: string) => void;
  open?: boolean;          // controlled by the app, so Settings can open it too
  onOpen?: () => void;
  onClose?: () => void;
}

interface Region { id: string; name: string }

/** The header button that shows where you are exploring, and the setting to change country and state/province. */
export function RegionPicker({ countries, country, state, onChoose, open = false, onOpen, onClose }: Props) {
  return (
    <>
      <button type="button" className="region-btn" onClick={onOpen} aria-haspopup="dialog"
        aria-label={`Region: ${state?.name ?? "loading"}${country ? `, ${country.name}` : ""}. Change country or ${kindName(country?.kind).toLowerCase()}`}>
        <Icon name="pin" size={18} />
        <span className="region-name">{state?.name ?? "Choose region"}</span>
        {country && <span className="region-country">{country.name}</span>}
      </button>
      {open && createPortal(
        <RegionDialog countries={countries} country={country} state={state} onClose={() => onClose?.()}
          onChoose={(c, r) => { onClose?.(); onChoose(c, r); }} />, document.body)}
    </>
  );
}

/** One searchable list. It opens on the chosen country's states; "Change country" turns the same list into countries. */
function RegionDialog({ countries, country, state, onChoose, onClose }: Props & { onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [countryId, setCountryId] = useState(country?.id ?? "IND");
  const [step, setStep] = useState<"region" | "country">("region");
  const [regions, setRegions] = useState<Region[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => { dlg.current?.showModal(); }, []);

  // The list of states/provinces comes from the chosen country's own file, loaded when it is picked.
  useEffect(() => {
    let live = true;
    setRegions(null); setFailed(false);
    loadJson<{ features: { properties: Region }[] }>(`regions/${countryId}.json`)
      .then(g => { if (live) setRegions(g.features.map(f => ({ id: f.properties.id, name: f.properties.name })).sort((a, b) => a.name.localeCompare(b.name))); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [countryId]);

  const chosen = countries.find(c => c.id === countryId);
  const picking = step === "country";
  const what = picking ? "country" : kindName(chosen?.kind).toLowerCase();
  const rows: Region[] | null = picking ? countries : regions;
  const shown = rows?.filter(r => r.name.toLowerCase().includes(q.trim().toLowerCase()));
  const current = picking ? countryId : state?.id;
  const pick = (id: string) => {
    if (picking) { setCountryId(id); setStep("region"); setQ(""); }
    else onChoose(countryId, id);
  };

  return (
    <dialog ref={dlg} className="region-dialog" onClose={onClose}>
      <div className="rd-head">
        <h2>{picking ? "Choose a country" : "Where are you going?"}</h2>
        <IconButton icon="x" label="Close" onClick={() => dlg.current?.close()} />
      </div>
      {!picking && (
        <button type="button" className="rd-country" onClick={() => { setStep("country"); setQ(""); }}>
          <Icon name="globe" size={20} /><span>{chosen?.name ?? "Country"}</span><span className="rd-change">Change country</span>
        </button>
      )}
      <SearchField key={step} value={q} onChange={setQ} placeholder={`Search for a ${what}`} />
      {failed && !picking && <EmptyState title="Couldn't load this list" hint="Check your connection, then choose the country again." />}
      {!rows && !failed && <Skeleton rows={6} label="Loading" />}
      {shown?.length === 0 && <EmptyState title="Nothing found" hint="Try a different spelling." />}
      <ul className="rd-list">
        {shown?.map(r => (
          <li key={r.id}><button type="button" aria-current={r.id === current ? "true" : undefined} onClick={() => pick(r.id)}>{r.name}{r.id === current && <Icon name="check" size={20} />}</button></li>
        ))}
      </ul>
    </dialog>
  );
}
