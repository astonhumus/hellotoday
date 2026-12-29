import { afterEach, describe, expect, it, vi } from "vitest";
import { checkForUpdate } from "./update";

const browser = (reg: unknown, onLine = true) => vi.stubGlobal("navigator", { onLine, serviceWorker: { getRegistration: async () => reg } });
/** A new version that finishes downloading a moment after the check starts. */
const downloading = (end: "installed" | "redundant") => {
  let tell = () => {};
  const worker = { state: "installing", addEventListener: (_: string, f: () => void) => { tell = f; }, removeEventListener: () => {} };
  const reg: Record<string, unknown> = { waiting: null, installing: null };
  reg.update = async () => { reg.installing = worker; setTimeout(() => { worker.state = end; if (end === "installed") reg.waiting = worker; tell(); }, 5); };
  return reg;
};
afterEach(() => vi.unstubAllGlobals());

describe("checkForUpdate", () => {
  it("says so when this is the newest version", async () => { browser({ waiting: null, installing: null, update: async () => {} }); expect(await checkForUpdate()).toBe("current"); });
  it("waits for a new version to finish downloading", async () => { browser(downloading("installed")); expect(await checkForUpdate()).toBe("ready"); });
  it("reports a download that broke off", async () => { browser(downloading("redundant")); expect(await checkForUpdate()).toBe("failed"); });
  it("finds a version that is already waiting, even offline", async () => { browser({ waiting: {} }, false); expect(await checkForUpdate()).toBe("ready"); });
  it("does not claim to be up to date when offline or when the check fails", async () => {
    browser({ waiting: null }, false); expect(await checkForUpdate()).toBe("offline");
    browser({ waiting: null, update: async () => { throw new Error("network"); } }); expect(await checkForUpdate()).toBe("failed");
  });
  it("copes with no stored copy", async () => { browser(undefined); expect(await checkForUpdate()).toBe("unsupported"); });
});
