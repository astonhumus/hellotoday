import { useEffect, useState } from "react";

// "Check for updates" in Settings. The app also looks by itself once an hour (PwaBar); this asks straight away.
export type UpdateState =
  | "idle" | "checking"
  | "current"      // this is the newest version
  | "ready"        // a newer one is downloaded and waits for a reload
  | "offline" | "failed"
  | "unsupported"; // no saved copy on this device (private window, development): the page always comes from the network

const registration = async () => { try { return await navigator.serviceWorker?.getRegistration(); } catch { return undefined; } };

/** Resolves once a version being downloaded is ready, or has been given up. */
const settled = (w: ServiceWorker) => new Promise<void>(resolve => {
  const check = () => { if (w.state !== "installing") { w.removeEventListener("statechange", check); resolve(); } };
  w.addEventListener("statechange", check);
  check();
});

export async function checkForUpdate(): Promise<UpdateState> {
  const reg = await registration();
  if (!reg) return "unsupported";
  if (reg.waiting) return "ready"; // already downloaded, even without a connection
  if (!navigator.onLine) return "offline";
  try {
    await reg.update();
    const coming = reg.installing;
    if (coming) {
      await settled(coming);
      if (coming.state === "redundant") return "failed"; // the download broke off
    }
  } catch { return navigator.onLine ? "failed" : "offline"; }
  return reg.waiting ? "ready" : "current";
}

/** Switches to the downloaded version and reloads. */
export async function applyUpdate() {
  const waiting = (await registration())?.waiting;
  if (!waiting) return location.reload();
  let done = false;
  const reload = () => { if (!done) { done = true; location.reload(); } };
  navigator.serviceWorker.addEventListener("controllerchange", reload, { once: true });
  waiting.postMessage({ type: "SKIP_WAITING" });
  window.setTimeout(reload, 4000); // in case the browser never announces the switch
}

export function useUpdateCheck() {
  const [state, setState] = useState<UpdateState>("idle");
  useEffect(() => { // one may have arrived by itself already
    let live = true;
    void registration().then(reg => { if (live && reg?.waiting) setState("ready"); });
    return () => { live = false; };
  }, []);
  const check = async () => { setState("checking"); setState(await checkForUpdate()); };
  return { state, check };
}
