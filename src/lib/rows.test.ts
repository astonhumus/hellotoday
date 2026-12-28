import { describe, expect, it } from "vitest";
import { writeTolerant } from "./rows";

/** A database without some columns: refuses a row that mentions one, the way PostgREST words it. */
const dbWithout = (...missing: string[]) => {
  const stored: Record<string, unknown>[][] = [];
  const write = async (rows: Record<string, unknown>[]) => {
    const col = missing.find(m => rows.some(r => m in r));
    if (col) return { error: { message: `Could not find the '${col}' column of 'places' in the schema cache` } };
    stored.push(rows);
    return { error: null };
  };
  return { write, stored };
};

describe("writeTolerant", () => {
  it("sends null for a cleared field, so the old value goes away", async () => {
    const db = dbWithout();
    await writeTolerant(db.write, [{ id: "a", hours: null }]);
    expect(db.stored).toEqual([[{ id: "a", hours: null }]]);
  });
  it("still saves on an older database when the missing columns are empty", async () => {
    const db = dbWithout("photo", "hours", "fee", "season", "address", "featured");
    const res = await writeTolerant(db.write, [{ id: "a", photo: null, hours: null, fee: null, season: null, address: "x", featured: false }]);
    expect(res.error).toBeNull();
    expect(db.stored).toEqual([[{ id: "a" }]]);
  });
  it("reports an error rather than quietly dropping something typed", async () => {
    const db = dbWithout("hours");
    const res = await writeTolerant(db.write, [{ id: "a", hours: "9 to 5" }]);
    expect(res.error).not.toBeNull();
    expect(db.stored).toEqual([]);
  });
});
