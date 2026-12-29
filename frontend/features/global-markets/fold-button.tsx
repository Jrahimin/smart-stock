"use client";

import { ChevronDown } from "lucide-react";

/** Opens and closes a long section on phones. Wider screens always show the section, so there the button is hidden. */
export function FoldButton({ controls, label, onToggle, open }: { controls: string; label: string; onToggle: () => void; open: boolean }) {
  return (
    <button aria-controls={controls} aria-expanded={open} aria-label={label} className="gm-fold-button" onClick={onToggle} type="button">
      <ChevronDown aria-hidden="true" size={20} />
    </button>
  );
}
