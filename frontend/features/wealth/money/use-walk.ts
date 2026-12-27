"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import { clearLabels, flow, isCalm } from "./money-coins";
import { useMoneyPage } from "./money-context";
import { crossed, daysAt, daysOf, PAST_GAP, placeOf } from "./money-flow";
import { addDays, daysBetween } from "./money-format";
import { doneStops, todayStop, type Stop } from "./money-stops";
import type { HoldingType, MoneyView } from "./money-types";

type State = { at: string; look: HoldingType | null; restart: string };
export type Walk = ReturnType<typeof useWalk>;

/**
 * The day under the needle. The strip is a normal sideways scroller, so where it stands is the day:
 * a stop behind (by its id), today, or any day ahead (as an ISO day). A new `restart` begins from today again.
 */
export function useWalk(view: MoneyView, restart: string) {
  const { f, t } = useMoneyPage();
  const done = useMemo(() => doneStops(view), [view]);
  const days = useMemo(() => daysOf(view), [view]);
  const start = done.length * PAST_GAP;
  const end = start + (days.length ? placeOf(daysBetween(view.today, days[days.length - 1].on)) : 0);
  const [state, setState] = useState<State>({ at: view.today, look: null, restart });
  const now: State = state.restart === restart ? state : { at: view.today, look: null, restart };
  const stop: Stop = done.find((item) => item.id === now.at) ?? todayStop(view);
  const day = stop.state === "today" && now.at > view.today && now.at.length === 10 ? now.at : view.today;
  const [playing, setPlaying] = useState(false);
  const [reel, stage] = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const [at, job, rest, hold] = [useRef(view.today), useRef(0), useRef<ReturnType<typeof setTimeout>>(undefined), useRef<{ at: number; left: number; moved: boolean; speed: number; x: number; from: number } | null>(null)];

  const touching = useRef(false);
  /** The stretch being played now, from one big day to the next. */
  const [leg, setLeg] = useState<{ from: string; to: string } | null>(null);
  const auto = useRef(false);

  const halt = useCallback(() => {
    job.current += 1;
    auto.current = false;
    setPlaying(false);
    setLeg(null);
  }, [job]);

  /** Straight to today, with no coins on the way. */
  const jump = useCallback((look: HoldingType | null) => {
    halt();
    clearLabels(stage.current);
    at.current = view.today;
    setState({ at: view.today, look, restart });
    reel.current?.scrollTo({ behavior: "instant", left: start });
  }, [at, halt, reel, restart, stage, start, view.today]);

  // New facts or a new paper: the strip stands at today before anyone sees it.
  useLayoutEffect(() => {
    job.current += 1;
    at.current = view.today;
    reel.current?.scrollTo({ behavior: "instant", left: start });
  }, [at, job, reel, restart, start, view]);
  const [facts, setFacts] = useState(view);
  if (facts !== view) {
    setFacts(view);
    setPlaying(false);
    setState({ at: view.today, look: now.look, restart });
  }
  useEffect(() => () => { job.current += 1; clearTimeout(rest.current); }, [job, rest]);

  function glide(to: number) {
    const box = reel.current;
    if (!box) return;
    halt();
    const [mine, from] = [job.current, box.scrollLeft];
    if (isCalm()) return void (box.scrollLeft = to);
    const time = Math.min(1500, 380 + Math.abs(to - from) * 0.55);
    const begin = performance.now();
    const step = (moment: number) => {
      if (mine !== job.current) return;
      const p = Math.min(1, Math.max(0, (moment - begin) / time));
      box.scrollLeft = from + (to - from) * (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  const spots = useMemo(() => [...done.map((_, index) => index * PAST_GAP), start, ...days.map(({ on }) => start + placeOf(daysBetween(view.today, on)))], [days, done, start, view.today]);
  const place = now.at === view.today ? start : day > view.today ? start + placeOf(daysBetween(view.today, day)) : done.findIndex((item) => item.id === stop.id) * PAST_GAP;

  function settle() {
    clearTimeout(rest.current);
    const mine = job.current;
    rest.current = setTimeout(() => {
      const left = reel.current?.scrollLeft ?? start;
      const to = spots.reduce((best, spot) => (Math.abs(spot - left) < Math.abs(best - left) ? spot : best), start);
      if (!auto.current && !hold.current && !touching.current && mine === job.current && Math.abs(left - to) > 1) glide(to);
    }, 160);
  }

  function onScroll() {
    const box = reel.current;
    if (!box) return;
    const x = box.scrollLeft - start;
    const behind = Math.round(-x / PAST_GAP);
    const next = behind > 0 ? done[Math.max(0, done.length - behind)]?.id ?? view.today : addDays(view.today, daysAt(Math.min(x, end - start)));
    // Let go anywhere, the strip comes to rest on a day that has something to tell.
    settle();
    if (next === at.current) return;
    const ahead = (id: string) => (id.length === 10 ? id : view.today);
    const [from, to] = [ahead(at.current), ahead(next)];
    at.current = next;
    setState((before) => ({ at: next, look: next === view.today && before.restart === restart ? before.look : null, restart }));
    const picture = stage.current;
    if (!picture || from === to) return;
    if (!isCalm()) lean(picture, daysBetween(from, to));
    const dates = crossed(view, from, to);
    // The picture first draws the new day, so coins find the things they fly between.
    if (dates.length) requestAnimationFrame(() => flow(picture, dates, from < to, { gain: (amount) => `${t.home.flow.gain} +${f.taka(amount)}`, own: (amount) => `${t.home.flow.own} ${f.taka(amount)}` }));
  }

  function step(by: number) {
    const next = by > 0 ? spots.find((spot) => spot > place + 0.5) : spots.findLast((spot) => spot < place - 0.5);
    if (next !== undefined) {
      showAll();
      glide(next);
    }
  }

  /** On a small screen the picture has to be seen together with the strip that moves it. */
  function showAll() {
    const [picture, box] = [stage.current, reel.current];
    if (!picture || !box) return;
    const top = Number.parseFloat(getComputedStyle(picture).scrollMarginTop) || 0;
    if (picture.getBoundingClientRect().top < top - 1 || box.getBoundingClientRect().bottom > window.innerHeight) picture.scrollIntoView({ behavior: isCalm() ? "auto" : "smooth", block: "start" });
  }

  /** Goes from one big day to the next and waits there. What happens every month is added up on the way. */
  function play() {
    if (playing) return halt();
    const box = reel.current;
    if (!box) return;
    halt();
    showAll();
    const mine = job.current;
    const bigs = days.filter(({ big }, index) => big || index === days.length - 1).map(({ on }) => ({ on, spot: start + placeOf(daysBetween(view.today, on)) }));
    let [x, day] = place >= end || place < start ? [start, view.today] : [place, now.at];
    auto.current = true;
    setPlaying(true);
    const go = () => {
      const next = bigs.find(({ spot }) => spot > x + 0.5);
      if (!next) return halt();
      const [from, far, begin] = [x, next.spot - x, performance.now()];
      const time = Math.min(4600, Math.max(2600, 1500 + far * 0.9));
      setLeg({ from: day, to: next.on });
      const tick = (moment: number) => {
        if (mine !== job.current) return;
        const p = Math.min(1, Math.max(0, (moment - begin) / time));
        box.scrollLeft = from + far * (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
        if (p < 1) return void requestAnimationFrame(tick);
        [x, day] = [next.spot, next.on];
        setLeg(null);
        setTimeout(() => { if (mine === job.current) go(); }, 3000);
      };
      requestAnimationFrame(tick);
    };
    go();
  }

  /** A mouse has no swipe of its own, so it pulls the strip and lets it roll out. */
  const drag = {
    onPointerCancel: () => { hold.current = null; },
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      halt();
      if (event.pointerType === "mouse" && event.button === 0) hold.current = { at: event.timeStamp, from: event.currentTarget.scrollLeft, left: event.clientX, moved: false, speed: 0, x: event.clientX };
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const held = hold.current;
      if (!held) return;
      if (!held.moved && Math.abs(event.clientX - held.left) > 4) {
        held.moved = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      held.speed = 0.7 * held.speed + (0.3 * (held.x - event.clientX)) / Math.max(1, event.timeStamp - held.at);
      held.at = event.timeStamp;
      held.x = event.clientX;
      if (held.moved) event.currentTarget.scrollLeft = held.from + held.left - event.clientX;
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const held = hold.current;
      hold.current = null;
      if (!held?.moved || isCalm()) return;
      const [box, mine] = [event.currentTarget, job.current];
      let [x, speed, old] = [box.scrollLeft, event.timeStamp - held.at > 90 ? 0 : held.speed, performance.now()];
      const roll = (moment: number) => {
        if (mine !== job.current || Math.abs(speed) < 0.02) return;
        const passed = Math.min(50, Math.max(0, moment - old));
        old = moment;
        x += speed * passed;
        speed *= 0.997 ** passed;
        box.scrollLeft = x;
        requestAnimationFrame(roll);
      };
      requestAnimationFrame(roll);
    },
    // A finger resting on the strip still holds it.
    onTouchCancel: () => { touching.current = false; settle(); },
    onTouchEnd: () => { touching.current = false; settle(); },
    onTouchStart: () => { touching.current = true; },
    onWheel: halt,
  };

  const onStop = (to: Stop) => glide(to.state === "today" ? start : to.on > view.today ? start + placeOf(daysBetween(view.today, to.on)) : Math.max(0, done.findIndex((item) => item.id === to.id)) * PAST_GAP);
  // The strip is drawn once, so it reaches the newest version through this.
  const goRef = useRef(onStop);
  useEffect(() => { goRef.current = onStop; });

  return {
    /** Goes to a day, ahead or behind. */
    onStop, goRef,
    atEnd: place >= end, atStart: place <= 0, day, days, done, drag, end, leg, look: now.look, onScroll, play, playing, reel, stage, start, step, stop,
    /** Takes a thing in hand, or puts it back. */
    onLook: jump,
  };
}

/** The picture leans a little against the pull, then stands straight again. */
const upright = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
function lean(picture: HTMLElement, days: number) {
  picture.style.setProperty("--pull", `${Math.max(-8, Math.min(8, days * -0.7)).toFixed(1)}deg`);
  clearTimeout(upright.get(picture));
  upright.set(picture, setTimeout(() => picture.style.setProperty("--pull", "0deg"), 140));
}
