"use client";

import { Fragment, useMemo, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";

import { cashOf, nameOf, type Play, useDay, useMoneyPage } from "./money-context";
import { isSealed } from "./money-asks";
import { Seal } from "./money-details";
import { daysBetween } from "./money-format";
import { staysIn } from "./money-ahead";
import { fitOf, Thing } from "./money-art";
import s from "./money-home.module.css";
import { Rich } from "./money-pieces";
import { LaterHead, LoanChip, Run } from "./money-later";
import { moneyOn, paidBy, wayBy } from "./money-flow";
import { aheadStops, coinsOf, stacksOf, thingsOf, type Stop, type Thing as Held } from "./money-stops";
import type { HoldingType, MoneyView } from "./money-types";
import type { Walk } from "./use-walk";

const vars = (values: Record<string, string | number>) => values as CSSProperties;

/** Where each object stands: one curved row, or two when there are many. In percent of the picture. */
function placesFor(count: number, single: number, width: number, reach: number, spread: number) {
  if (count <= single) {
    const w = Math.min(width, reach / count);
    const gap = Math.min(w * 1.1, spread, 99 / count);
    const middle = (count - 1) / 2;
    return Array.from({ length: count }, (_, i) => ({ gap, h: 74, w, x: 50 + (i - middle) * gap, y: 93 - (middle ? (Math.abs(i - middle) / middle) ** 2 * 7 : 0) }));
  }
  const back = Math.floor(count / 2);
  return Array.from({ length: count }, (_, i) => {
    const [row, index] = i < back ? [back, i] : [count - back, i - back];
    const w = Math.min(width * 0.8, (i < back ? 80 : 92) / row);
    const gap = Math.min(w * 1.22, (95 - w) / Math.max(1, row - 1));
    return { gap, h: i < back ? 45 : 49, w: i < back ? w * 0.88 : w, x: 50 + (index - (row - 1) / 2) * gap, y: i < back ? 56 : 97 };
  });
}
const TRAY = [50, 46, 64, 82, 95, 100];

/** A stack of coins with its label standing right on top of it. */
function Coins({ at, children, count, own = false, wait = 0 }: { at: number; children?: ReactNode; count: number; own?: boolean; wait?: number }) {
  const [width, step] = [64, 10];
  const columns = Math.ceil(count / 10);
  const [w, h] = [columns * (width + 5) - 5, (Math.min(10, count) - 1) * step + 36];
  const look = own ? ["#0a4a38", "#0f6149", "#1d8162", "#d9b463"] : ["#8d5f1b", "#b9862f", "#e6bf69", "#fff0c0"];
  return (
    <div className={s.coins} style={vars({ "--x": `${at}%` })}>
      {children ? <p>{children}</p> : null}
      <svg aria-hidden="true" style={vars({ "--h": h })} viewBox={`0 0 ${w} ${h}`}>
        {Array.from({ length: count }, (_, i) => {
          const [x, y] = [width / 2 + Math.floor(i / 10) * (width + 5), h - 20 - (i % 10) * step];
          return (
            <g key={i} style={{ animationDelay: `${wait + i * 0.04}s` }}>
              <ellipse cx={x} cy={y + 8} fill={look[0]} rx={width / 2 - 1} ry="11" /><rect fill={look[1]} height="8" width={width - 2} x={x - width / 2 + 1} y={y} />
              <ellipse cx={x} cy={y} fill={look[2]} rx={width / 2 - 1} ry="11" stroke={look[3]} strokeWidth="1.3" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const Coin = ({ from, gone = false, phone = [], to, wait = 0 }: { from: number; gone?: boolean; phone?: number[]; to: number; wait?: number }) => (
  <i aria-hidden="true" className={gone ? `${s.fly} ${s.gone}` : s.fly} style={vars({ "--d": `${wait}s`, "--from": `${from}%`, "--pfrom": `${phone[0] ?? from}%`, "--pto": `${phone[1] ?? to}%`, "--to": `${to}%` })}><b /></i>
);

/** What a chosen day looks like, in things instead of a table. */
function Scenery({ stop, view }: { stop: Stop; view: MoneyView }) {
  const { f, t } = useMoneyPage();
  const words = t.home.stage;
  const stamp = stampOf(stop, f.digits, t);
  const mark = (x: number) => stamp ? <span className={`${s.stamp} ${stop.state === "past" ? "" : s.maybe}`} style={vars({ "--x": `${x}%` })}>{stamp}</span> : null;
  if (stop.scene === "stacks") {
    const { gain, own } = stacksOf(stop);
    const profit = gain > 0 ? Math.max(1, Math.min(20, Math.round((10 * gain) / (own || gain)))) : 0;
    return (
      <>
        <Coins at={57} count={10} own>{stop.holding?.type === "dps" ? words.own : words.yours}<b>{f.taka(own)}</b></Coins>
        {profit ? <Coins at={84} count={profit} wait={0.45}>{words.new}<b className={s.gold}>+{f.taka(gain)}</b></Coins> : null}
      </>
    );
  }
  if (stop.scene === "coins") return <><Coins at={67} count={Math.min(30, coinsOf(stop))} />{mark(88)}</>;
  if (stop.scene === "ring") {
    const now = (stop.holding && wayBy(stop.holding, view.today)) ?? 0;
    const round = 2 * Math.PI * 47;
    return (
      <>
        <svg aria-hidden="true" className={s.ring} viewBox="0 0 104 104"><circle cx="52" cy="52" r="47" /><circle cx="52" cy="52" r="47" strokeDasharray={round} style={vars({ "--from": round * (1 - Math.min(0.5, now)), "--to": round / 2 })} /></svg>
        <span className={s.percent}>{f.digits(50)}%</span>
      </>
    );
  }
  if (stop.scene === "flow") {
    const [from, to] = stop.item?.kind === "receive" ? [76, 26] : [26, 76];
    return <><svg aria-hidden="true" className={s.arc} preserveAspectRatio="none" viewBox="0 0 100 100"><path d="M31 36 Q50 -6 69 36" /></svg><Coin from={from} to={to} /></>;
  }
  return mark(74);
}

function stampOf({ day, place, scene }: Stop, digits: (value: number) => string, t: ReturnType<typeof useMoneyPage>["t"]) {
  if (scene === "free") return t.kind("loan", { kind: "pay", last: true });
  if (place) return place.name;
  if (!day) return null;
  if (day.kind === "lakh") return t.journey.lakh(digits(day.value / 100_000));
  return day.kind === "first" || day.kind === "opened" || day.kind === "renewed" ? t.home.line.done : null;
}

export type StageProps = {
  /** An invented person's money, or an amount still being typed. */
  example?: "theirs" | "typing";
  onAdd?: () => void;
  play?: Play | null;
  things?: Held[];
  view: MoneyView;
  walk: Walk;
};

export function Stage({ example, onAdd, play, things: given, view, walk }: StageProps) {
  const { day, look, onLook, onStop, step, stop } = walk;
  const { f, open, spend, t } = useMoneyPage();
  const days = useDay();
  const words = t.home;
  // On a day ahead the same things stand there, each with what it should hold by then.
  const now = useMemo(() => moneyOn(view, view.today), [view]);
  const then = useMemo(() => moneyOn(view, day), [view, day]);
  const later = !look && day > view.today;
  const things: Array<Held & { over?: boolean }> = given ?? (later ? then.things : thingsOf(view));
  const home = !look && stop.scene === "all";
  const isToday = !look && !later && stop.state === "today";
  const focus = look ?? stop.holding?.type;
  const flow = !look && stop.scene === "flow";
  const spare = Boolean(onAdd) && (isToday || later) && things.length < 4;
  const count = things.length + Number(spare);
  const [wide, phone] = [placesFor(count, 5, 24, 92, 25), placesFor(count, 4, 30, 94, 33)];
  const drawn: Array<Held & { over?: boolean }> = focus && !home && !things.some((thing) => thing.type === focus) ? [...things, { type: focus, value: null }] : things;
  if (flow && !drawn.some((thing) => thing.type === "cash")) drawn.push({ type: "cash", value: null });

  // The nearest day money comes, unless one has passed and still waits for an answer.
  const ahead = useMemo(() => aheadStops(view), [view]);
  const next = !isToday || example === "typing" ? undefined : walk.done.find((item) => item.state === "ask" && item.item?.kind === "mature") ?? ahead.find((item) => item.item?.kind === "mature" && item.holding?.rate && !staysIn(item.holding)) ?? ahead[0];
  const sealed = (type: HoldingType) => { const mine = view.holdings.filter((holding) => holding.type === type); return mine.length > 0 && mine.every((holding) => isSealed(holding, spend)); };
  const asking = new Set(isToday ? walk.done.filter((item) => item.state === "ask").map((item) => item.holding!.type) : []);

  // A sideways swipe on the picture goes one day along; a tap on a thing still counts as a tap.
  const start = useRef<number | null>(null);
  const moved = useRef(false);
  const down = (event: PointerEvent) => { start.current = event.clientX; moved.current = false; };
  const up = (event: PointerEvent) => {
    const by = start.current === null ? 0 : event.clientX - start.current;
    start.current = null;
    moved.current = Math.abs(by) > 12;
    if (Math.abs(by) > 48) step(by < 0 ? 1 : -1);
  };

  const size = { coins: [30, 38, 31], flow: [25, 31, 76], free: [30, 42, 50], one: [30, 42, 50], ring: [28, 40, 50], stacks: [29, 34, 24] } as const;
  const shown = size[look || stop.scene === "all" ? "one" : stop.scene];
  /** The mouse tilts the picture a little, as if it were a real shelf. */
  const tilt = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--ry", `${(((event.clientX - box.left) / box.width - 0.5) * 7).toFixed(1)}deg`);
    event.currentTarget.style.setProperty("--rx", `${((0.5 - (event.clientY - box.top) / box.height) * 5).toFixed(1)}deg`);
  };
  const level = (event: PointerEvent<HTMLDivElement>) => ["--rx", "--ry"].forEach((name) => event.currentTarget.style.setProperty(name, "0deg"));
  /** The one paper of a kind can show how far it has come. */
  const paper = (type: HoldingType) => {
    const mine = view.holdings.filter((holding) => holding.type === type);
    return mine.length === 1 && (isToday || later) ? mine[0] : undefined;
  };
  /** Until the instalments are known a DPS shows what goes in each month, never an empty total. */
  const monthlyOf = ({ type, value }: Held) => {
    const mine = type === "dps" && !value ? view.holdings.filter((holding) => holding.type === "dps") : [];
    return mine.length && mine.every((holding) => !holding.start_on) ? t.today.card.monthly(f.taka(mine.reduce((sum, holding) => sum + (holding.amount ?? 0), 0))) : null;
  };
  const noteOf = ({ over, type, value }: Held & { over?: boolean }) => {
    const mine = paper(type);
    if (over) return words.flow.ended;
    // The figure is what the owner put in. The interest so far is not in it.
    if (type === "dps" && value) return mine?.months && mine.start_on ? words.flow.paid(f.digits(paidBy(mine, day)), f.digits(mine.months)) : words.flow.paidIn;
    if (mine?.type === "fdr" && mine.ends_on && mine.ends_on > day) return days.about(t.today.card.daysLeft(f.digits(daysBetween(day, mine.ends_on))), mine);
    return null;
  };
  const style = (thing: Held & { over?: boolean }, index: number) => {
    const on = !home && thing.type === focus && !(flow && thing.type === "cash");
    const giver = flow && thing.type === "cash";
    const [a, b] = [wide[index] ?? wide[0], phone[index] ?? phone[0]];
    const place = (at: typeof a, w: number) => home ? [at.x, at.y, at.w, at.h] : on ? [shown[2], 94, w, 90] : giver ? [24, 94, w, 90] : [at.x < 50 ? -25 : 125, 94, at.w, 60];
    const [x, y, w, h] = place(a ?? { h: 68, gap: 0, w: 20, x: 50, y: 93 }, shown[0]);
    const [px, py, pw, ph] = place(b ?? { h: 68, gap: 0, w: 20, x: 50, y: 93 }, shown[1]);
    const landing = play?.kind === "land" && play.type === thing.type && isToday;
    return {
      className: `${s.thing} ${!home && !on && !giver ? s.away : ""} ${landing ? s.landing : ""} ${thing.over ? s.over : ""}`,
      style: vars({ "--fit": fitOf(thing.type), "--h": h, "--ph": ph, "--pw": pw, "--px": px, "--py": py, "--w": w, "--x": x, "--y": y }),
    };
  };
  const spots = (type: HoldingType) => {
    const index = things.findIndex((thing) => thing.type === type);
    return [wide[index]?.x ?? 50, phone[index]?.x ?? 50];
  };
  const cash = spots("cash");
  // A confirmed amount is shown on the thing it reached.
  const target = play ? spots(play.kind === "got" && cashOf(view) ? "cash" : play.type) : cash;
  const gap = wide.at(-1)!;
  const gapPhone = phone.at(-1)!;
  const deep = `${count > 5 ? s.deep : ""} ${count > 4 ? s.deepPhone : ""}`;

  return (
    <div className={`${s.stage} ${example === "theirs" ? s.sample : ""} ${later ? s.later : isToday ? "" : s[`lamp_${look ? "put" : stop.state}`]}`} onPointerCancel={() => { start.current = null; }} onPointerDown={down} onPointerLeave={level} onPointerMove={tilt} onPointerUp={up} ref={walk.stage}>
      {later ? <LaterHead day={day} example={Boolean(example)} now={now} then={then} view={view} /> : <Head example={example} home={isToday} look={look} monthly={look ? monthlyOf({ type: look, value: things.find((thing) => thing.type === look)?.value ?? null }) : null} onHome={() => onLook(null)} stop={stop} things={things} view={view} />}
      <LoanChip now={now} shown={later} then={then} />
      {next ? (
        <button className={s.next} onClick={() => onStop(next)} type="button">
          {next.state === "ask" ? (next.on === view.today ? words.ask.early : words.state.ask) : `${days.when(next.on, next.holding)}${next.state === "in" && !(next.item?.kind === "mature" && next.holding && staysIn(next.holding)) ? `, ${words.stage.coming}` : ""}`}<b>{next.item && next.state !== "mark" ? f.taka(next.item.amount) : <Title stop={next} />}</b>
        </button>
      ) : null}
      <div className={`${s.scene} ${home ? deep : ""}`} style={vars({ "--tray": home ? TRAY[Math.min(count, 5)] : stop.scene === "stacks" ? 96 : 78, "--trayPhone": home ? [50, 58, 78, 98][count] ?? 100 : stop.scene === "stacks" || flow ? 98 : 74 })}>
        <div className={s.world}>
        <span aria-hidden="true" className={s.tray}><i /><i /></span>
        {drawn.map((thing, index) => {
          const { className, style: at } = style(thing, index);
          const mine = paper(thing.type);
          const way = mine && !thing.over ? wayBy(mine, day) : null;
          return <button data-thing={thing.type} aria-label={t.types[thing.type]} className={className} disabled={className.includes(s.away) || example === "typing"} key={play?.kind === "land" && play.type === thing.type ? `${thing.type}${play.n}` : thing.type} onClick={() => { if (!moved.current) onLook(look === thing.type ? null : thing.type); moved.current = false; }} style={at} type="button">{way === null ? null : <svg aria-hidden="true" className={s.halo} viewBox="0 0 104 104"><circle cx="52" cy="52" r="48" /><circle cx="52" cy="52" pathLength="100" r="48" style={{ strokeDashoffset: 100 * (1 - way) }} /></svg>}<Thing type={thing.type} />{asking.has(thing.type) ? <i className={s.asks}>?</i> : isToday && !example && sealed(thing.type) ? <Seal /> : null}</button>;
        })}
        {spare ? <button aria-label={words.again} className={s.gap} onClick={onAdd} style={vars({ "--h": gap.h, "--ph": gapPhone.h, "--pw": gapPhone.w, "--px": gapPhone.x, "--py": gapPhone.y, "--w": gap.w, "--x": gap.x, "--y": gap.y })} type="button">+</button> : null}
        </div>
        {!isToday && !later && !look ? <Scenery key={stop.id} stop={stop} view={view} /> : null}
        {isToday && play?.amount ? <span className={s.plus} key={`plus${play.n}`} style={vars({ "--px": `${target[1]}%`, "--x": `${target[0]}%` })}>{play.type === "loan" ? "−" : "+"}{f.taka(play.amount)}</span> : null}
        {isToday && play?.kind === "paid" ? <Coin from={cash[0]} gone key={`paid${play.n}`} phone={[cash[1], target[1]]} to={target[0]} /> : null}
        {isToday && play?.kind === "got" ? [0, 1, 2].map((i) => <Coin from={spots(play.type)[0]} gone key={`got${play.n}${i}`} phone={[spots(play.type)[1], target[1]]} to={target[0]} wait={i * 0.15} />) : null}
      </div>
      {isToday || later ? (
        <div className={`${s.names} ${things.some(noteOf) ? s.noted : ""}`}>
          {things.map((thing, index) => (
            <Fragment key={thing.type}>
              {index === Math.floor(count / 2) ? <i className={`${count > 5 ? s.rowWide : ""} ${count > 4 ? s.rowPhone : ""}`} /> : null}
              <button disabled={example === "typing"} onClick={() => onLook(thing.type)} style={vars({ "--g": wide[index].gap, "--pg": phone[index].gap })} type="button">
                {t.types[thing.type]}<b>{monthlyOf(thing) ?? (thing.value === null || thing.over ? "—" : !thing.value && asking.size ? words.stage.waiting : thing.type === "cash" && later && !then.cashKnown ? (thing.value > 0 ? <Run sign="+" value={thing.value} /> : "—") : <Run value={thing.value} />)}</b>{noteOf(thing) ? <small>{noteOf(thing)}</small> : null}
              </button>
            </Fragment>
          ))}
          {spare ? <span style={vars({ "--g": gap.gap, "--pg": gapPhone.gap })}>{words.stage.where[0]}<b>{words.stage.where[1]}</b></span> : null}
        </div>
      ) : <Story example={Boolean(example)} look={look} open={open} stop={stop} view={view} />}
      <div aria-hidden="true" className={s.flow} data-coins="" />
    </div>
  );
}

/** The short name of a day, used on the line and in the picture. */
export function Title({ stop }: { stop: Stop }) {
  const { f, hidden, t } = useMoneyPage();
  const { day, holding, item, place } = stop;
  if (stop.state === "today") return t.home.line.today;
  if (place) return place.name;
  if (item && holding) return t.itemName(nameOf(t, holding), holding.type, item);
  if (!day || !holding) return null;
  const mark = t.journey.mark;
  const text = {
    extra: () => mark.extra(f.taka(day.value)), finished: () => mark.finished(f.taka(day.value)), first: () => mark.first, half: () => mark.half, half_loan: () => mark.halfLoan,
    lakh: () => (hidden ? mark.hidden : mark.lakh(t.journey.lakh(f.digits(day.value / 100_000)))), opened: () => mark.opened(holding.type), renewed: () => mark.renewed,
  }[day.kind]();
  const lead = nameOf(t, holding) || (["finished", "opened", "renewed"].includes(day.kind) ? t.types[holding.type] : "");
  return lead ? `${lead}: ${text}` : text;
}

function Head({ example, home, look, monthly, onHome, stop, things, view }: Pick<StageProps, "example" | "view"> & Pick<Walk, "look" | "stop"> & { home: boolean; monthly: string | null; onHome: () => void; things: Held[] }) {
  const { f, t } = useMoneyPage();
  const days = useDay();
  const words = t.home;
  const total = things.reduce((sum, thing) => sum + (thing.value ?? 0), 0);
  const tag = example ? <span className={`${s.tag} ${example === "theirs" ? s.tagSample : s.tag_past}`}>{example === "theirs" ? words.example : words.have}</span> : null;
  if (home) {
    return (
      <div className={s.head}><div>
        <p className={s.kick}>{tag}{example ? (example === "theirs" ? words.first.sample : words.first.typed) : f.date(view.today, true)}</p>
        <p className={`${s.big} ${example ? "" : s.text}`}>{example ? f.taka(total) : !things.length ? (view.totals.owe ? words.loanNoted : words.again) : things.length === 1 ? words.stage.firstOne : words.places(f.digits(things.length), false)}</p>
        {example === "theirs" ? <p className={s.why}>{words.first.yours}</p> : null}
      </div></div>
    );
  }
  const thing = things.find((item) => item.type === look);
  const { holding, item, state } = stop;
  // A day money moves shows the amount; every other day shows its name.
  const amount = item && item.amount && !(item.kind === "mature" && !holding?.rate) && state !== "mark" ? f.taka(item.amount) : null;
  return (
    <div className={s.head}>
      {look ? (
        <div><p className={s.kick}>{tag}{t.types[look]}</p><p className={s.big}>{monthly ?? (thing?.value === null || !thing ? "—" : f.taka(thing.value))}</p></div>
      ) : (
        <div aria-live="polite">
          <p className={s.kick}>{tag}<span className={`${s.tag} ${s[`tag_${state}`]}`}>{words.state[state]}</span>{days.date(stop.on, holding, true)}{holding?.start_approx ? "" : `, ${stop.on > view.today ? t.inDays(daysBetween(view.today, stop.on), f.digits) : stop.on === view.today ? words.line.today : t.agoShort(daysBetween(stop.on, view.today), f.digits)}`}</p>
          <p className={`${s.big} ${amount ? "" : s.text}`}>{amount ?? <Title stop={stop} />}</p>
          {amount ? <p className={s.why}><Title stop={stop} /></p> : null}
        </div>
      )}
      <button className={s.home} onClick={onHome} type="button">{look ? words.all : words.back}</button>
    </div>
  );
}

/** One plain sentence about the day, and the way to its details. */
function Story({ example, look, open, stop, view }: { example: boolean; look: HoldingType | null; open: ReturnType<typeof useMoneyPage>["open"]; stop: Stop; view: MoneyView }) {
  const { f, t } = useMoneyPage();
  const tell = useTell(view);
  const words = t.home.story;
  if (look) {
    const mine = view.holdings.filter((holding) => holding.type === look);
    return (
      <div className={s.story}>
        <p>{mine.length === 1 ? <Rich text={tell(mine[0])} /> : null}</p>
        {example ? null : mine.slice(0, 3).map((holding) => <button key={holding.id} onClick={() => open({ id: holding.id, kind: "paper" })} type="button">{mine.length > 1 ? `${nameOf(t, holding) || t.types[look]}, ${f.taka(holding.value)}` : t.home.details}</button>)}
      </div>
    );
  }
  const { day, holding, item, place, state } = stop;
  const { gain, own } = stop.scene === "stacks" ? stacksOf(stop) : { gain: 0, own: 0 };
  const text = state === "ask" ? words.ask
    : place ? words.place
    : item?.last ? words.free(f.taka(holding?.amount))
    : item?.kind === "mature" && holding && staysIn(holding) ? words.renews : item?.kind === "mature" ? (holding?.rate ? words.mature(f.taka(own), f.taka(gain)) : words.noRate)
    : item?.kind === "receive" ? words.receive
    : item ? (state === "pay" ? words.pay : words.put)
    : day?.kind === "finished" ? words.finished
    : day?.kind === "first" ? `${words.fromHere} ${words.coin}`
    : day?.kind === "lakh" && state === "past" ? words.coin
    : state === "mark" && view.journey?.next ? t.journey.paymentsLeft(f.digits(view.journey.next.payments_left), view.journey.next.payments_left === 1) : "";
  const details = () => {
    if (state === "ask" && item?.kind === "mature") return open({ id: holding!.id, kind: "mature" });
    if (state === "ask" || state === "pay" || state === "put" || (state === "in" && item?.kind !== "mature")) return open({ id: holding!.id, key: item!.key, kind: "date" });
    if (state !== "past") return open({ kind: "day", on: stop.on });
    const year = Number(stop.on.slice(0, 4));
    if (view.journey?.years.some((book) => book.year === year)) open({ kind: "year", year });
    else if (holding) open({ id: holding.id, kind: "paper" });
  };
  return <div className={s.story}><p>{text}</p>{example ? null : <button onClick={details} type="button">{t.home.details}</button>}</div>;
}

/** Something true about one thing that its owner did not see before. */
export function useTell(view: MoneyView) {
  const { f, t } = useMoneyPage();
  const days = useDay();
  const words = t.home.tell;
  return (holding: MoneyView["holdings"][number]) => {
    const total = (holding.expected_own ?? 0) + (holding.expected_profit ?? 0);
    const unchecked = holding.schedule.filter((item) => item.status === "unchecked").length;
    const places = thingsOf(view).length;
    if (unchecked) return t.added.unchecked(f.digits(unchecked));
    if (holding.type === "dps") {
      if (holding.ends_on && holding.expected_profit) return words.dps(days.date(holding.ends_on, holding, true), f.taka(total));
      const paid = holding.schedule.filter((item) => item.status === "ok").length;
      return !holding.start_on ? t.added.startLater : paid ? words.own(f.digits(paid), f.taka(holding.value)) : t.added.fresh.join(". ");
    }
    if (holding.type === "fdr") {
      if (!holding.ends_on) return t.added.laterRest;
      if (holding.ends_on <= view.today) return t.added.matured + f.stop;
      return holding.expected_profit ? (staysIn(holding) ? words.fdrRenews : words.fdr)(holding.start_approx ? days.date(holding.ends_on, holding, true) : days.when(holding.ends_on, holding), f.taka(total)) : t.today.card.missing.rate + f.stop;
    }
    if (holding.type === "sanchayapatra" && holding.payout && holding.gap_months && holding.ends_on) return words.payout(t.today.card.payout(f.taka(holding.payout), holding.gap_months), days.date(holding.ends_on, holding, true));
    if (holding.type === "sanchayapatra" && holding.expected_profit && holding.ends_on) return words.fdr(days.when(holding.ends_on, holding), f.taka(total));
    if (holding.type === "gold") return holding.value === null ? t.today.card.missing.price + f.stop : words.gold(f.taka(holding.value));
    if (holding.type === "loan") return holding.ends_on ? words.loan(f.digits(holding.schedule.filter((item) => item.status === "ahead").length), f.taka(holding.amount)) : holding.missing ? t.today.card.missing[holding.missing] + f.stop : t.added.loanFree;
    return places > 1 ? words.place(nameOf(t, holding) || t.types[holding.type], f.digits(places)) : t.added.have(f.taka(view.totals.have));
  };
}
