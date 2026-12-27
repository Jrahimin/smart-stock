import { staysIn, type Dated } from "./money-ahead";

/** Coins that show where money goes. They only decorate: every amount is also written on the page. */
export const isCalm = () => typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Words = { gain: (amount: number) => string; own: (amount: number) => string };
const [MANY, FLIGHT, BACK] = [26, 720, 460];

const find = (stage: HTMLElement, name: string) => stage.querySelector<HTMLElement>(`[data-thing="${name}"]`);

function middle(stage: HTMLElement, node: HTMLElement, up: number) {
  const [a, b] = [node.getBoundingClientRect(), stage.getBoundingClientRect()];
  return [a.left - b.left + a.width / 2, a.top - b.top + a.height * (1 - up)];
}

function coin(stage: HTMLElement, from: string, to: string, { own = false, time = FLIGHT, wait = 0 } = {}) {
  const layer = stage.querySelector<HTMLElement>("[data-coins]");
  const [start, end] = [find(stage, from), find(stage, to)];
  if (!layer || !start || !end || layer.childElementCount >= MANY) return;
  const node = document.createElement("i");
  if (own) node.dataset.own = "";
  layer.append(node);
  const [[x1, y1], [x2, y2]] = [middle(stage, start, 0.62), middle(stage, end, 0.55)];
  const high = Math.min(y1, y2) - Math.min(95, 30 + Math.abs(x2 - x1) * 0.22);
  const steps = Array.from({ length: 15 }, (_, i) => {
    const [p, q] = [i / 14, 1 - i / 14];
    const size = p < 0.12 ? 0.5 + p * 4 : p > 0.86 ? 1 - (p - 0.86) * 3.4 : 1;
    return { opacity: p === 0 || p === 1 ? 0 : 1, transform: `translate(${x1 * q + x2 * p}px,${q * q * y1 + 2 * q * p * high + p * p * y2}px) perspective(300px) rotateY(${p * 540}deg) scale(${size})` };
  });
  node.animate(steps, { delay: wait, duration: time, easing: "cubic-bezier(.4,.05,.5,1)", fill: "both" }).onfinish = () => {
    node.remove();
    end.animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 320 });
  };
}

function label(stage: HTMLElement, from: string, text: string, { gain = false, wait = 0 } = {}) {
  const layer = stage.querySelector<HTMLElement>("[data-coins]");
  const start = find(stage, from);
  if (!layer || !start) return;
  const node = document.createElement("b");
  if (gain) node.dataset.gain = "";
  node.textContent = text;
  layer.append(node);
  const [x, y] = middle(stage, start, 0.9);
  const at = `translate(${Math.max(8, Math.min(stage.clientWidth - node.offsetWidth - 8, x - node.offsetWidth / 2))}px,`;
  const top = y + (gain ? 32 : 0);
  node.animate([
    { opacity: 0, transform: `${at}${top + 26}px) scale(.7)` }, { offset: 0.14, opacity: 1, transform: `${at}${top}px)` },
    { offset: 0.82, opacity: 1, transform: `${at}${top}px)` }, { opacity: 0, transform: `${at}${top - 14}px)` },
  ], { delay: wait, duration: 2600, fill: "both" }).onfinish = () => node.remove();
}

/** Takes away the amounts of an earlier day. */
export const clearLabels = (stage: HTMLElement | null) => stage?.querySelectorAll("[data-coins] b").forEach((node) => node.remove());

/** Shows the dates just passed on the strip. Going back in time sends the coins back. */
export function flow(stage: HTMLElement, dates: Dated[], forward: boolean, words: Words) {
  if (isCalm() || document.hidden) return;
  if (!forward || dates.some(({ item }) => item.kind === "mature")) clearLabels(stage);
  const ends = dates.filter(({ holding, item }) => item.kind === "mature" && !staysIn(holding));
  const shown = [...dates.filter(({ item }) => item.kind !== "mature").slice(-4), ...ends.slice(-2)];
  shown.forEach(({ holding, item }, index) => {
    const wait = index * 85;
    const go = (from: string, to: string, more: { own?: boolean; wait: number }) => (forward ? coin(stage, from, to, more) : coin(stage, to, from, { ...more, time: BACK }));
    if (item.kind === "pay") return go("cash", holding.type, { wait });
    if (item.kind === "receive") return go(holding.type, "cash", { wait });
    const profit = item.amount - item.own;
    for (let i = 0; i < 6; i += 1) go(holding.type, "cash", { own: true, wait: wait + i * 75 });
    if (profit > 0) for (let i = 0; i < 2; i += 1) go(holding.type, "cash", { wait: wait + 620 + i * 110 });
    if (!forward) return;
    label(stage, holding.type, words.own(item.own), { wait });
    if (profit > 0) label(stage, holding.type, words.gain(profit), { gain: true, wait: wait + 420 });
  });
}
