"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { c, useMoneyPage } from "./money-context";
import { payments, Picture, Stamp, usePaperById } from "./money-pieces";
import { CloseButton } from "./sheet-parts";

/** A year, page by page, from dates already done. What was only assumed is counted apart. The last page shows no amounts. */
export function YearSheet({ year }: { year: number }) {
  const { f, open, t, view } = useMoneyPage();
  const paper = usePaperById();
  const [index, setIndex] = useState(0);
  const books = view.journey?.years ?? [];
  const book = books.find((item) => item.year === year);
  const words = t.year;
  const pages: ReactNode[] = [];
  if (book) {
    pages.push(<div className={c("yc")}><i>My Money</i><b>{f.digits(year)}</b><u>{words.yours}</u></div>);
    if (book.saved_count || book.saved_count_before) {
      pages.push(
        <>
          <h2>{book.saved_count ? words.saved(f.digits(book.saved_count)) : words.before.saved(f.digits(book.saved_count_before))}</h2>
          <div className={c("ygrid")}>{Array.from({ length: 12 }, (_, month) => month + 1).map((month) => <span key={month}>{book.saved_months.includes(month) || book.saved_months_before.includes(month) ? <Stamp before={!book.saved_months.includes(month)} index={month} text={f.shortMonth(month)} /> : <em>{f.shortMonth(month)}</em>}</span>)}</div>
          <p className={c("yb1")}>{words.own} <b>{f.taka(book.saved)}</b></p>
          {book.saved_count && book.saved_before ? <p className={c("yf")}>{words.before.part(f.taka(book.saved_before))}</p> : null}
        </>,
      );
    }
    const profit = book.payouts + book.matured_profit;
    if (profit > 0) {
      const before = books.find((item) => item.year === year - 1);
      const last = before ? before.payouts + before.matured_profit : 0;
      pages.push(
        <>
          <Picture art="money-tree" className="tr" /><h2>{words.brought}</h2><p className={c("ynb")}>+{f.taka(profit)}</p>
          <div className={c("yl")}>
            {book.payouts ? <p><span>{words.payouts(f.digits(book.payout_count + book.payout_count_before))}</span><b>{f.taka(book.payouts)}</b></p> : null}
            {book.matured_profit && book.finished.length ? <p><span>{words.finished(paper(book.finished[0])?.type ?? "fdr")}{book.finished.length > 1 ? ` +${f.digits(book.finished.length - 1)}` : ""}</span><b>{f.taka(book.matured_profit)}</b></p> : null}
          </div>
          {last > 0 ? <p className={c("yb1")}>{words.lastYear(f.digits(year - 1), f.taka(last))}</p> : null}
          <p className={c("yf")}>{book.payouts_before ? words.before.part(f.taka(book.payouts_before)) : words.onlyReceived}</p>
        </>,
      );
    }
    if (book.emi_count && book.loan_start !== null && book.loan_end !== null) {
      const left = view.holdings.filter((holding) => holding.type === "loan" && holding.ends_on).flatMap(payments).filter((item) => item.status === "ahead").length;
      pages.push(
        <>
          <h2>{words.slips(f.digits(book.emi_count))}</h2><Picture art="loan" />
          <p className={c("ynb sm")}>{f.taka(book.loan_start)}<ChevronRight aria-hidden="true" size={24} />{f.taka(book.loan_end)}</p>
          {left ? <p className={c("yb1")}>{t.today.card.emisLeft(f.digits(left))}</p> : null}
        </>,
      );
    }
    const tags = [
      book.saved_count ? words.tags.saved(f.digits(book.saved_count)) : "", book.payout_count ? words.tags.payouts(f.digits(book.payout_count)) : "",
      book.finished.length ? words.tags.finished(f.digits(book.finished.length)) : "", book.emi_count ? words.tags.emi(f.digits(book.emi_count)) : "",
    ].filter(Boolean);
    const earlier = [book.saved_count_before ? words.before.saved(f.digits(book.saved_count_before)) : "", book.payout_count_before ? words.before.payouts(f.digits(book.payout_count_before)) : ""].filter(Boolean);
    pages.push(
      <>
        <div className={c("post")}><i>My Money {f.digits(year)}</i><b>{f.digits(book.stamps || book.saved_count_before + book.payout_count_before)}</b><u>{book.stamps ? (book.stamps === 1 ? words.stamp : words.stamps) : words.before.big}</u><div className={c("ps")}>{tags.map((tag) => <span key={tag}>{tag}</span>)}{earlier.map((tag) => <span className={c("soft")} key={tag}>{tag}</span>)}</div></div>
        <p className={c("yf")}>{words.noAmounts}</p>
      </>,
    );
  }
  const last = pages.length - 1;
  const turn = (by: number) => (index + by > last ? open(null) : setIndex(Math.max(0, index + by)));
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") setIndex((page) => Math.min(last, page + 1));
      if (event.key === "ArrowLeft") setIndex((page) => Math.max(0, page - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);
  if (!book) return null;
  return (
    <div className={c("ystory")}>
      <div aria-hidden="true" className={c("yp")}>{pages.map((_, page) => <i className={c(page <= index ? "on" : "")} key={page} />)}</div>
      <CloseButton />
      <div aria-live="polite" className={c("ypg")} key={index}>{pages[index]}</div>
      <div className={c("ynav")}><button aria-label={words.previous} disabled={!index} onClick={() => turn(-1)} type="button"><ChevronLeft aria-hidden="true" size={22} /></button><button className={c("yg")} onClick={() => turn(1)} type="button">{index < last ? words.next : t.close}</button></div>
    </div>
  );
}
