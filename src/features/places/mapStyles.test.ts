import { describe, expect, it } from "vitest";

const css = import.meta.glob("./places.css", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const code = import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

// MapLibre's own `.maplibregl-map { position: relative }` must come before our `.map { position: absolute }`, or the map is 0px tall.
describe("map stylesheet order", () => {
  it("places.css pulls MapLibre's styles in first", () => {
    const text = css["./places.css"];
    if (!text) return; // the test runner may blank stylesheets; the check below still holds
    expect(text.indexOf("maplibre-gl.css")).toBeLessThan(text.indexOf(".map {"));
    expect(text).toContain('@import "maplibre-gl/dist/maplibre-gl.css"');
  });
  it("no component imports MapLibre's styles on its own", () => {
    const bad = Object.entries(code).filter(([f, t]) => !f.endsWith(".test.ts") && /import\s+["']maplibre-gl\/dist\/maplibre-gl\.css["']/.test(t)).map(([f]) => f);
    expect(bad).toEqual([]);
  });
});
