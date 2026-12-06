import { expect, it } from "vitest";
import { noticeChanges } from "./recent-notices";
import type { Point } from "./market-data";

it("does not treat a same-day reference duplicate as the prior notice", () => {
  const points = [
    { time: "2026-12-02T17:15:00+06:00", value: 17370, quality: "notice_time" },
    { time: "2026-12-04T18:00:00Z", value: 17954.98971193, quality: "reference" },
    { time: "2026-12-05T00:00:00+06:00", value: 17955, quality: "notice_date" },
  ] as Point[];
  expect(noticeChanges(points, null, 11.664).at(-1)?.change).toBe(6823);
});
