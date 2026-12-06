"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { backendApiGetFresh } from "@/lib/api/backend-api-client";
import { AdminSection } from "./admin-data-table";

type Feed = {
  asset: string;
  provider: string;
  daily: number;
  samples: number;
  events: number;
  last_bar: string | null;
  freshness: string;
  first_source_at: string | null;
  last_source_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  retry_at: string | null;
};
function stamp(value: string | null) {
  return value ? new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : "—";
}
export function GlobalMarketHealth() {
  const [open, setOpen] = useState(false);
  const health = useQuery({
    queryKey: ["admin", "global-markets", "health"],
    enabled: open,
    staleTime: 60_000,
    queryFn: ({ signal }) => backendApiGetFresh<Feed[]>("/global-markets/health", undefined, { signal }),
  });
  return (
    <AdminSection title="Global market feeds" className="admin-section-compact">
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Provider health and coverage</summary>
        {health.isLoading && <p role="status">Loading feeds…</p>}
        {health.isError && (
          <p role="status">
            Feed health is unavailable. <button onClick={() => void health.refetch()}>Retry</button>
          </p>
        )}
        {health.data && (
          <div className="admin-data-table-shell" style={{ overflowX: "auto" }}>
            <table className="admin-table">
              <thead>
                <tr>
                  {[
                    "Asset",
                    "Source",
                    "State",
                    "Daily / samples / notices",
                    "Latest OHLC day",
                    "Coverage (Dhaka)",
                    "Last success (Dhaka)",
                    "Next check (Dhaka)",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {health.data.map((f) => (
                  <tr key={f.asset}>
                    <td>{f.asset}</td>
                    <td>{f.provider}</td>
                    <td>{f.last_error ?? f.freshness}</td>
                    <td>
                      {f.daily} / {f.samples} / {f.events}
                    </td>
                    <td>{f.last_bar?.slice(0, 10) ?? "—"}</td>
                    <td>
                      {stamp(f.first_source_at)} – {stamp(f.last_source_at)}
                    </td>
                    <td>{stamp(f.last_success_at)}</td>
                    <td>{stamp(f.retry_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </AdminSection>
  );
}
