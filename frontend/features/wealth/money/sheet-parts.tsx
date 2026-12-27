"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type InputHTMLAttributes, type ReactNode } from "react";

import { parseSavingsNumber } from "@/features/wealth/lib/savings-input";

import { c, useMoneyPage } from "./money-context";

/** The browser's own dialog keeps focus inside, closes on Escape and covers the whole screen. */
export function SheetFrame({ children, className = "", label, onClose }: { children: ReactNode; className?: string; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Without this the browser starts on the close button.
    dialog?.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => dialog?.close();
  }, []);
  return (
    <dialog aria-label={label} className={c(`sheet ${className}`)} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} ref={ref}>
      <div className={c("sh")}>{children}</div>
    </dialog>
  );
}

export function CloseButton() {
  const { open, t } = useMoneyPage();
  return <button aria-label={t.close} className={c("ib")} onClick={() => open(null)} type="button"><X aria-hidden="true" size={21} /></button>;
}

export const SheetHead = ({ title }: { title?: string }) => <div className={c("adh")}><span />{title ? <h2>{title}</h2> : <span />}<CloseButton /></div>;

export const Field = ({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className={c("fi")}><i>{label}</i><input {...input} /></label>
);
export const AmountField = (props: { label: string } & InputHTMLAttributes<HTMLInputElement>) => <Field autoComplete="off" inputMode="decimal" {...props} />;

/** A number typed by hand, in Bangla or English digits. Empty or broken input becomes null. */
export const typed = (value: FormDataEntryValue | string | null | undefined) => (typeof value === "string" ? parseSavingsNumber(value) : null);
