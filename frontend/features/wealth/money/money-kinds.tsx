"use client";

import { ChevronRight, Plus } from "lucide-react";

import { Thing } from "./money-art";
import { useMoneyPage } from "./money-context";
import s from "./money-home.module.css";
import type { HoldingType } from "./money-types";

const TYPES: HoldingType[] = ["cash", "dps", "fdr", "sanchayapatra", "gold", "stock", "property", "loan", "other"];

/** Every kind of money, one tap from its first question. */
export function Tiles({ look, others }: {
  /** The big ones of a first visit, the small ones beside the book, or pictures only. */
  look: "first" | "few" | "plain";
  /** Only what is not here yet. */
  others?: boolean;
}) {
  const { open, t, view } = useMoneyPage();
  // Cash and shares are one paper each, so theirs opens instead of a new one.
  const mine = (type: HoldingType) => (type === "cash" || type === "stock" ? view.holdings.find((holding) => holding.type === type) : undefined);
  const types = look === "plain" ? TYPES.filter((type) => !(others ? view.holdings.find((holding) => holding.type === type) : mine(type))) : TYPES;
  // The long English name may break on a narrow phone.
  return (
    <div className={`${s.tiles} ${s[look] ?? ""}`}>
      {types.map((type) => {
        const paper = mine(type);
        return (
          <button key={type} onClick={() => open(paper ? { id: paper.id, kind: "paper" } : { kind: "add", type })} type="button">
            <Thing type={type} /><span><b>{t.types[type].replace("Sanchaya", "Sanchaya\u00ad")}</b>{look === "first" ? <i>{t.home.wonder[type]}</i> : null}</span>
            {look === "plain" ? null : <u aria-hidden="true">{paper ? <ChevronRight /> : <Plus />}{look === "first" ? t.home.where.add : null}</u>}
          </button>
        );
      })}
    </div>
  );
}
