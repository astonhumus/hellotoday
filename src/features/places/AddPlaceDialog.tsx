import { useEffect, useRef, useState } from "react";
import type { Category, Place } from "../../types";
import { formatCoords, parseCoords } from "../../lib/coords";
import { notify } from "../../lib/ui";
import { LocationPicker } from "./LocationPicker";
import { PhotoField } from "./PhotoField";
import { supabase } from "../../lib/supabase";
import { useDirtyClose } from "../../lib/useDirtyClose";
import { LIMITS } from "../../lib/limits";
import { addressAt } from "../../lib/address";

interface Props {
  categories: Category[];
  districts: string[];
  editing: Place | null;
  center?: [number, number];
  zoom?: number;
  onSave: (p: Omit<Place, "id">, id?: string) => void;
  onClose: () => void;
}

// Local date (not UTC), so people in India can pick today before 5:30am.
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : "");

export function AddPlaceDialog({ categories, districts, editing, center, zoom, onSave, onClose }: Props) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(editing?.name ?? "");
  const [category, setCategory] = useState(editing?.category ?? categories[0]?.id ?? "");
  const [district, setDistrict] = useState(editing?.district ?? "");
  const [coordText, setCoordText] = useState(editing ? formatCoords(editing.lat, editing.lng) : "");
  const [desc, setDesc] = useState(editing?.desc ?? "");
  const [phone, setPhone] = useState(editing?.phone ?? "");
  const [website, setWebsite] = useState(editing?.website ?? "");
  const [approx, setApprox] = useState(editing?.approx ?? false);
  const [visited, setVisited] = useState(editing?.visited ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [photo, setPhoto] = useState(editing?.photo ?? "");
  const [hours, setHours] = useState(editing?.hours ?? "");
  const [fee, setFee] = useState(editing?.fee ?? "");
  const [season, setSeason] = useState(editing?.season ?? "");
  const [featured, setFeatured] = useState(!!editing?.featured);
  // The address fills itself in from the map spot until someone types their own (then it is left alone).
  const [address, setAddress] = useState(editing?.address ?? "");
  const [addrAuto, setAddrAuto] = useState(!editing?.address);
  const [addrLooking, setAddrLooking] = useState(false);

  useEffect(() => { dlg.current?.showModal(); }, []);
  const dirty = name !== (editing?.name ?? "") || district !== (editing?.district ?? "") || desc !== (editing?.desc ?? "") || phone !== (editing?.phone ?? "")
    || website !== (editing?.website ?? "") || notes !== (editing?.notes ?? "") || visited !== (editing?.visited ?? "") || category !== (editing?.category ?? categories[0]?.id ?? "")
    || coordText !== (editing ? formatCoords(editing.lat, editing.lng) : "") || approx !== (editing?.approx ?? false)
    || photo !== (editing?.photo ?? "") || hours !== (editing?.hours ?? "") || fee !== (editing?.fee ?? "") || season !== (editing?.season ?? "")
    || (!addrAuto && address !== (editing?.address ?? "")) || featured !== !!editing?.featured;
  const cancel = useDirtyClose(dlg, dirty);
  const parsed = parseCoords(coordText);

  // Look the address up once the pin stops moving (typing coordinates, dragging the pin).
  const lookupSeq = useRef(0); // an answer for an earlier spot is ignored
  const lookupAddress = (lat: number, lng: number) => {
    const seq = ++lookupSeq.current;
    setAddrLooking(true);
    return addressAt(lat, lng).then(text => {
      if (seq !== lookupSeq.current) return text;
      setAddrLooking(false);
      if (text) setAddress(cur => (addrAutoRef.current ? text.slice(0, LIMITS.address) : cur));
      return text;
    });
  };
  const addrAutoRef = useRef(addrAuto);
  addrAutoRef.current = addrAuto;
  useEffect(() => {
    lookupSeq.current++;
    setAddrLooking(false);
    if (!addrAuto) return;
    setAddress(""); // the old spot's address doesn't belong to the new one
    if (!parsed) return;
    const t = window.setTimeout(() => void lookupAddress(parsed.lat, parsed.lng), 700);
    return () => window.clearTimeout(t);
  }, [parsed?.lat, parsed?.lng, addrAuto]); // eslint-disable-line react-hooks/exhaustive-deps
  const [locating, setLocating] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  // Turn on GPS and fill in the coordinates from where the admin is standing.
  const locate = () => {
    if (!navigator.geolocation) return void notify("This browser can't give your location.", "error");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLocating(false);
        setCoordText(formatCoords(pos.coords.latitude, pos.coords.longitude));
        setAccuracy(Math.round(pos.coords.accuracy));
        setApprox(pos.coords.accuracy > 100); // a weak GPS fix is flagged as approximate
      },
      err => {
        setLocating(false);
        void notify(err.code === err.PERMISSION_DENIED ? "Location is blocked. Allow it for this site in your browser settings, then try again."
          : "Couldn't get your location. Move to an open area and try again.", "error");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false); // a second tap while the address is still being looked up must not add the place twice
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed || !name.trim() || savingRef.current) return;
    if (website.trim() && !safeUrl(website.trim())) return void notify("The website must start with http:// or https://", "error");
    if (photo.trim() && !/^https:\/\//i.test(photo.trim())) return void notify("The picture address must start with https://", "error");
    savingRef.current = true;
    setSaving(true);
    // No address typed and the lookup hasn't come back yet: give it a moment (it is remembered, so this is usually instant).
    let addr = address.trim();
    if (!addr && addrAuto) addr = (await Promise.race([addressAt(parsed.lat, parsed.lng), new Promise<null>(r => setTimeout(() => r(null), 3000))]))?.slice(0, LIMITS.address) ?? "";
    if (!dlg.current?.open) return; // cancelled while waiting
    onSave({
      name: name.trim(), category, district: district.trim() || undefined, address: addr || undefined, lat: parsed.lat, lng: parsed.lng,
      desc: desc.trim() || undefined, phone: phone.trim() || undefined,
      website: safeUrl(website.trim()) || undefined, approx: approx || undefined,
      visited: visited || undefined, notes: notes.trim() || undefined,
      featured: featured || undefined,
      photo: photo.trim() || undefined, hours: hours.trim() || undefined, fee: fee.trim() || undefined, season: season.trim() || undefined,
      // An edit keeps the place's closure as it is (the form does not change it).
      ...(editing ? { closure: editing.closure, closureNote: editing.closureNote, closedOn: editing.closedOn } : {})
    }, editing?.id);
  };

  const hint = parsed
    ? `Latitude ${parsed.lat.toFixed(5)}, longitude ${parsed.lng.toFixed(5)}`
    : coordText
      ? "Couldn't read that. Use “lat, lng”, degrees/minutes/seconds, or a Google Maps link."
      : "In Google Maps, right-click a spot and click the coordinates to copy them, then paste here.";

  return (
    <dialog ref={dlg} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{editing ? "Edit place" : "Add a place"}</h2>
        <label>Name *<input value={name} onChange={e => setName(e.target.value)} required maxLength={120} autoComplete="off" /></label>
        <div className="row">
          <label>Category *
            <select value={category} onChange={e => setCategory(e.target.value)}>
              {categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label>District<input value={district} onChange={e => setDistrict(e.target.value)} list="district-list" maxLength={60} autoComplete="off" /></label>
        </div>
        <datalist id="district-list">{districts.map(d => <option key={d} value={d} />)}</datalist>
        <div className="loc-bar">
          <button type="button" className="btn" onClick={locate} disabled={locating}>{locating ? "Getting your location…" : "Use my current location (GPS)"}</button>
          {accuracy != null && <span className="hint">Accurate to about {accuracy} m</span>}
        </div>
        <LocationPicker center={center} zoom={zoom} point={parsed} accuracy={accuracy} onMove={p => { setCoordText(formatCoords(p.lat, p.lng)); setAccuracy(null); }} />
        <label>Coordinates *
          <input value={coordText} onChange={e => setCoordText(e.target.value)} required autoComplete="off"
            placeholder="24.8089, 93.9426" />
        </label>
        <p className={"hint" + (coordText && !parsed ? " bad" : "")}>{hint}</p>
        <label>Address
          <textarea value={address} rows={2} maxLength={LIMITS.address} placeholder={addrLooking ? "Looking up the address…" : "Filled in from the map spot, or type your own"}
            onChange={e => { setAddress(e.target.value); setAddrAuto(!e.target.value.trim()); }} />
        </label>
        <p className="hint">
          {addrLooking ? "Looking up the address for this spot…"
            : addrAuto && address ? "Filled in from OpenStreetMap. Edit it if it isn't quite right."
            : !parsed ? "Set the location first: the address is filled in from it."
            : addrAuto ? "No address was found for this spot. You can type one."
            : <>Your own address is kept. <button type="button" className="link" onClick={() => { setAddrAuto(true); setAddress(""); void lookupAddress(parsed.lat, parsed.lng); }}>Fill in from the map instead</button></>}
        </p>
        <label>Description<textarea value={desc} onChange={e => setDesc(e.target.value)} rows={2} maxLength={1000} /></label>
        <label className="check feature-check">
          <input type="checkbox" checked={featured} onChange={e => setFeatured(e.target.checked)} />
          <span><strong>Feature on the home page</strong><small>Shown to every visitor under “Featured places”. Pick the best few, ideally with a picture.</small></span>
        </label>
        <details className="more" open={!!(editing && (editing.visited || editing.notes || editing.phone || editing.website || editing.approx || editing.photo || editing.hours || editing.fee || editing.season))}>
          <summary>More details</summary>
          <div className="more-body">
            <div className="row">
              <label>Opening hours<input value={hours} onChange={e => setHours(e.target.value)} maxLength={LIMITS.hours} placeholder="Mon-Sat 9am-6pm" /></label>
              <label>Entry fee or price<input value={fee} onChange={e => setFee(e.target.value)} maxLength={LIMITS.fee} placeholder="Free, or Rs 20 per person" /></label>
            </div>
            <label>Best time to visit<input value={season} onChange={e => setSeason(e.target.value)} maxLength={LIMITS.season} placeholder="October to March" /></label>
            {supabase && <PhotoField value={photo} onChange={setPhoto} />}
            <div className="row">
              <label>Date last checked (shown publicly)<input type="date" value={visited} onChange={e => setVisited(e.target.value)} max={today()} /></label>
            </div>
            <label>Tips (shown publicly)<textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} maxLength={2000} placeholder="What to order, best time, who to ask for, parking…" /></label>
            <div className="row">
              <label>Phone<input value={phone} onChange={e => setPhone(e.target.value)} type="tel" maxLength={40} /></label>
              <label>Website<input value={website} onChange={e => setWebsite(e.target.value)} type="url" placeholder="https://" maxLength={300} /></label>
            </div>
            <label className="check"><input type="checkbox" checked={approx} onChange={e => setApprox(e.target.checked)} /> Location is approximate</label>
          </div>
        </details>
        <div className="actions">
          <button type="button" className="btn" onClick={cancel}>Cancel</button>
          <button type="submit" className="btn primary" disabled={saving || !parsed || !name.trim()}>{saving ? "Saving…" : "Save place"}</button>
        </div>
      </form>
    </dialog>
  );
}
