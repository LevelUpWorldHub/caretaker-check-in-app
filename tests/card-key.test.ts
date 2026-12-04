import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkInCardKey } from "@/lib/card-key";

// Regression for f92b6b8 (fix: show the saved wording after a check-in changes
// status): cards were keyed by id only, so React kept the old local draft
// after a status change and showed a dropped edit instead of the saved text.

describe("check-in card key (covers f92b6b8)", () => {
  it("changes whenever the check-in is updated, and only then", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31);
    for (let i = 0; i < 500; i++) {
      const id = `ci_${rnd().toString(36)}`;
      const t1 = new Date(1_700_000_000_000 + rnd()).toISOString();
      const t2 = new Date(1_700_000_000_000 + rnd() + 1).toISOString();
      const a = { id, updatedAt: t1 };
      expect(checkInCardKey(a)).toBe(checkInCardKey({ ...a }));
      if (t1 !== t2) expect(checkInCardKey(a)).not.toBe(checkInCardKey({ id, updatedAt: t2 }));
      expect(checkInCardKey(a)).not.toBe(checkInCardKey({ id: `${id}x`, updatedAt: t1 }));
    }
  });

  it("the list keys each Card with checkInCardKey", () => {
    const src = readFileSync("src/components/checkin-list.tsx", "utf8");
    const keys = [...src.matchAll(/<Card\s+key=\{([^}]*)\}/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) expect(k).toBe("checkInCardKey(item)");
  });
});
