import { useEffect, useState } from "react";
import type { Overview, Quote } from "./market-data";

export function useCurrentOverview(data?: Overview) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!data) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      const deadlines = [...data.assets, ...data.gold_rates.map((r) => r.official)]
        .map((q) => Date.parse(q?.valid_until ?? ""))
        .filter((t) => t > time);
      if (deadlines.length) timer = setTimeout(refresh, Math.min(...deadlines) - time + 1);
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [data]);
  if (!data) return data;
  const age = (q: Quote): Quote => {
    if (!q.valid_until || Date.parse(q.valid_until) > now) return q;
    return {
      ...q,
      freshness: q.slug === "gold" && q.freshness === "closed" ? "awaiting_quote" : "stale",
    };
  };
  const assets = data.assets.map(age);
  const spotExpired = assets.some(
    (q) => ["gold", "usd-bdt"].includes(q.slug) && q.freshness === "stale",
  );
  return {
    ...data,
    assets,
    gold_rates: data.gold_rates.map((r) => {
      const official = r.official && age(r.official);
      return {
        ...r,
        official,
        spot_per_gram: spotExpired ? null : r.spot_per_gram,
        spot_per_bhori: spotExpired ? null : r.spot_per_bhori,
        difference_per_gram:
          spotExpired || official?.freshness !== "notice" ? null : r.difference_per_gram,
      };
    }),
  };
}
