import { useEffect, useId, useRef } from "react";
import css from "./planner.module.css";

const bottle = "M-37 27Q-35 34-43 39Q-54 45-54 58V128Q-54 147-35 148Q0 152 35 148Q54 147 54 128V58Q54 45 43 39Q35 34 37 27Z";
const liquids = [["#f08f7c", "#a94a55", "#fbc3b4"], ["#54deb2", "#14806b", "#aff2dc"]];
const top = (level: number) => 147 - 104 * level;
const flight = 680;

/** Tax leaves the red jar and stays with the person in the green one. Levels are shares (0 to 1) of amounts the caller already has. */
export function SavingsJars({ tax, saved, lowest, savedLabel }: { tax: number; saved: number; lowest: number | null; savedLabel: string }) {
  const id = useId().replaceAll(":", ""), root = useRef<SVGSVGElement>(null);
  const motion = useRef({ level: [0, 0], aim: [0, 0], coins: [] as { at: number; back: boolean }[], frame: 0, last: 0, lastCoin: -1000, start: () => {} });
  const ref = (name: string) => "url(#" + id + name + ")";

  useEffect(() => {
    const state = motion.current, svg = root.current!;
    const calm = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const water = svg.querySelectorAll("[data-water]"), wave = svg.querySelectorAll("[data-wave]"), air = svg.querySelector("[data-flight]")!;
    function draw(now: number) {
      // Eased by elapsed time, so it settles equally fast on slow and fast screens.
      const ease = 1 - Math.exp(-Math.min(400, now - state.last) / 95);
      let moving = false;
      state.last = now;
      state.level.forEach((level, i) => {
        const gap = state.aim[i] - level;
        const next = state.level[i] = calm || document.hidden || Math.abs(gap) < .001 ? state.aim[i] : level + gap * ease;
        if (next !== state.aim[i]) moving = true;
        const y = top(next), swell = Math.min(11, Math.abs(state.aim[i] - next) * 75) * Math.sin(now / 85);
        const surface = next < .004 ? "" : `M-55 ${y}q27 ${swell} 55 0t55 0`;
        water[i].setAttribute("d", surface && surface + "V155H-55Z");
        wave[i].setAttribute("d", surface && surface + "q-55 9-110 0");
      });
      state.coins = state.coins.filter((coin) => now - coin.at < flight);
      air.innerHTML = state.coins.map((coin) => {
        const part = Math.max(0, (now - coin.at) / flight), x = coin.back ? 1 - part : part, height = Math.sin(part * Math.PI);
        return `<use href="#${id}token" transform="translate(${71 + 198 * x} ${25 - 22 * height}) rotate(${part * 200 * (coin.back ? -1 : 1)}) scale(${Math.min(1, height * 1.6) * .95})"/>`;
      }).join("");
      state.frame = moving || state.coins.length ? requestAnimationFrame(draw) : 0;
    }
    state.start = () => {
      if (calm || document.hidden) { draw(performance.now()); return; }
      if (state.frame) return;
      state.last = performance.now();
      state.frame = requestAnimationFrame(draw);
    };
    return () => { cancelAnimationFrame(state.frame); state.frame = 0; };
  }, [id]);

  useEffect(() => {
    const state = motion.current, change = saved - state.aim[1], now = performance.now();
    const first = !state.last;
    state.aim = [tax, saved];
    if (!first && Math.abs(change) > .004 && !document.hidden && now - state.lastCoin > 90) {
      const count = Math.min(4, Math.ceil(Math.abs(change) * 5));
      for (let i = 0; i < count; i++) state.coins.push({ at: now + i * 80, back: change < 0 });
      state.lastCoin = now;
    }
    state.start();
  }, [tax, saved]);

  return <svg ref={root} viewBox="0 0 340 160" aria-hidden="true">
    <defs>
      <linearGradient id={id + "glass"}><stop stopColor="#bde0ff" stopOpacity=".46" /><stop offset=".07" stopColor="#fff" stopOpacity=".15" /><stop offset=".19" stopColor="#fff" stopOpacity=".04" /><stop offset=".66" stopColor="#abcfff" stopOpacity=".02" /><stop offset=".91" stopColor="#fff" stopOpacity=".18" /><stop offset="1" stopColor="#9ad9ff" stopOpacity=".4" /></linearGradient>
      <linearGradient id={id + "coin"} x2=".6" y2="1"><stop stopColor="#fff6ca" /><stop offset=".38" stopColor="#ffdb85" /><stop offset=".75" stopColor="#d38b34" /><stop offset="1" stopColor="#ffeaad" /></linearGradient>
      <radialGradient id={id + "shade"}><stop stopOpacity="var(--shade)" /><stop offset="1" stopOpacity="0" /></radialGradient>
      <path id={id + "bottle"} d={bottle} />
      <clipPath id={id + "inside"}><path d={bottle} transform="translate(0 4) scale(.92 .93)" /></clipPath>
      <g id={id + "token"}><circle r="10" fill={ref("coin")} stroke="#ffeabe" /><circle r="7.8" fill="none" stroke="#b06a27" /><text y="5" fontSize="14" textAnchor="middle" fontWeight="bold" fill="#7c480e">৳</text></g>
      {liquids.map(([light, dark], i) => <linearGradient key={light} id={id + "liquid" + i} x2=".24" y2="1"><stop stopColor={light} /><stop offset="1" stopColor={dark} /></linearGradient>)}
    </defs>
    <path d="M82 23Q170-11 258 23" fill="none" stroke="var(--muted)" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="2 5" />
    <g transform="translate(170 88)"><path d="M-29 0H28m-6-6 6 6-6 6" stroke="var(--muted)" strokeWidth="1.6" strokeLinecap="round" fill="none" /><use href={"#" + id + "token"} transform="scale(1.3)" /></g>
    {liquids.map(([light, , foam], i) => <g key={light} transform={`translate(${i ? 269 : 71} 0)`}><g data-jar={i ? "saved" : "tax"} className={i && saved > .9999 ? css.full : undefined}>
      <ellipse cy="149" rx="75" ry="10" fill={ref("shade")} /><ellipse cy="149" rx="46" ry="3" fill={light} opacity=".14" />
      <use href={"#" + id + "bottle"} fill="var(--jar)" stroke="var(--rim)" strokeOpacity=".7" />
      <g clipPath={ref("inside")}><path data-water="" fill={ref("liquid" + i)} /><path data-wave="" fill={foam} opacity=".83" /></g>
      <use href={"#" + id + "bottle"} fill={ref("glass")} />
      <path d="M-46 85V56Q-46 48-36 43M45 106V69" fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="4" opacity=".46" />
      <path d="M-42 136Q-40 144 0 144T42 136" stroke="#fff" fill="none" opacity=".45" strokeWidth="2" />
      <rect x="-42" y="21" width="84" height="11" rx="5" fill={ref("glass")} stroke="var(--rim)" strokeOpacity=".8" />
      <ellipse cy="21" rx="40" ry="4.5" fill="var(--rim-inside)" stroke="var(--rim)" strokeWidth="1.6" />
      {[0, 1, 2, 3, 4].map((mark) => <path key={mark} d={`M34 ${57 + mark * 17}h${mark % 2 ? 5 : 9}`} stroke="var(--rim)" strokeOpacity=".8" />)}
      {!i && lowest !== null && <path data-lowest="" d={`M-48 ${top(lowest)}h96`} stroke="var(--foreground)" strokeOpacity=".75" strokeWidth="1.8" strokeDasharray="4 3" />}
      <rect x="-25" y="78" width="50" height="26" rx="13" fill="var(--plate)" stroke="var(--rim)" strokeOpacity=".45" />
      <text y="95.5" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--foreground)">{i ? savedLabel : "Tax"}</text>
      {i === 1 && <g className={css.lid}><rect x="-44" y="15" width="88" height="14" rx="5" fill={ref("coin")} /><ellipse cy="15" rx="42" ry="4" fill="#ffe4a0" stroke="#fff2ca" /></g>}
    </g></g>)}
    <g data-flight="" />
  </svg>;
}
