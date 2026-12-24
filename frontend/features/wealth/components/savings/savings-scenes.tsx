"use client";

import { useId, type ReactNode } from "react";

import styles from "./savings.module.css";

/*
 * Seekable 3D shapes drawn as plain SVG. Every shape is a front face, a lit top and a left side,
 * made by pushing its outline up and to the left by `depth`. No numbers are calculated here:
 * callers pass finished values or a `valueAt(year)` from the view model.
 */
type Point = [number, number];
type Depth = [number, number];
type Tone = "green" | "stone" | "coral";

const line = (points: Point[]) => points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
/** Raw floats print differently on the server and in the browser, which breaks hydration. */
const r = (value: number) => Number(value.toFixed(1));
const face = (top: Point[], bottom: Point[]) => `${line(top)}${line([...bottom].reverse()).replace("M", "L")}Z`;
const push = (points: Point[], [dx, dy]: Depth): Point[] => points.map(([x, y]) => [x - dx, y - dy]);

/** Samples whole months, so monthly deposits never look like a staircase. */
function sample(years: number, x: (year: number) => number, y: (year: number) => number): Point[] {
  const months = Math.max(1, Math.round(years * 12));
  const step = Math.max(1, Math.ceil(months / 72));
  const points: Point[] = [];
  for (let month = 0; month < months; month += step) points.push([x(month / 12), y(month / 12)]);
  points.push([x(years), y(years)]);
  return points;
}

function Scene({ children, height, label, width }: {
  children: (paint: (name: string) => string) => ReactNode;
  height: number;
  label: string;
  width: number;
}) {
  const id = `s${useId().replace(/\W/g, "")}`;
  const paint = (name: string) => `url(#${id}-${name})`;
  return (
    <div aria-label={label} className={styles.scene} role="img" style={{ aspectRatio: `${width} / ${height}` }}>
      <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`}>
        <defs>
          {(["green", "stone", "coral"] as const).map((tone) => (
            <linearGradient id={`${id}-${tone}`} key={tone} x1="0" x2="0.25" y1="0" y2="1">
              <stop offset="0" style={{ stopColor: `var(--${tone}-1)` }} /><stop offset="1" style={{ stopColor: `var(--${tone}-2)` }} />
            </linearGradient>
          ))}
          {(["green", "stone", "coral"] as const).map((tone) => (
            <linearGradient id={`${id}-${tone}-top`} key={tone} x1="0" x2="1" y1="1" y2="0">
              <stop offset="0" style={{ stopColor: `var(--${tone}-t1)` }} /><stop offset="1" style={{ stopColor: `var(--${tone}-t2)` }} />
            </linearGradient>
          ))}
          <filter height="500%" id={`${id}-blur`} width="140%" x="-20%" y="-200%"><feGaussianBlur stdDeviation="8" /></filter>
        </defs>
        {children(paint)}
      </svg>
    </div>
  );
}

function Grid({ bottom, columns, left, right, top }: { bottom: number; columns: number; left: number; right: number; top: number }) {
  const across = Array.from({ length: 4 }, (_, index) => r(top + ((bottom - top) * index) / 4));
  const down = Array.from({ length: columns + 1 }, (_, index) => r(left + ((right - left) * index) / columns));
  return (
    <g className={styles.grid}>
      {across.map((y) => <path d={`M${left} ${y}H${right}`} key={`h${y}`} />)}
      {down.map((x) => <path d={`M${x} ${top}V${bottom}`} key={`v${x}`} />)}
    </g>
  );
}

function FloorShadow({ depth, from, paint, to, y }: { depth: Depth; from: number; paint: (name: string) => string; to: number; y: number }) {
  return <path className={styles.floor} d={`M${r(from - depth[0])} ${r(y - depth[1] / 2)}L${r(to - depth[0])} ${r(y - depth[1] / 2)}L${r(to + 8)} ${y + 8}L${from} ${y + 8}Z`} filter={paint("blur")} />;
}

function Solid({ bottom, depth, paint, tone, top }: { bottom: Point[]; depth: Depth; paint: (name: string) => string; tone: Tone; top: Point[] }) {
  return (
    <g>
      <path d={face([top[0], push([top[0]], depth)[0]], [bottom[0], push([bottom[0]], depth)[0]])} style={{ fill: `var(--${tone}-3)` }} />
      <path d={face(top, push(top, depth))} fill={paint(`${tone}-top`)} />
      <path d={face(top, bottom)} fill={paint(tone)} />
      <path className={styles.edge} d={line(top)} />
    </g>
  );
}

/** Thin lines across a top surface, one a year, so time can be read off the shape. */
function YearSeams({ depth, points, years }: { depth: Depth; points: Point[]; years: number }) {
  if (years < 2) return null;
  const from = points[0][0];
  const width = points[points.length - 1][0] - from;
  return (
    <g className={styles.seams}>
      {Array.from({ length: Math.ceil(years) - 1 }, (_, index) => {
        const x = from + (width * (index + 1)) / years;
        const nearest = points.reduce((best, point) => (Math.abs(point[0] - x) < Math.abs(best[0] - x) ? point : best));
        return <path d={`M${r(nearest[0])} ${r(nearest[1])}l${-depth[0]} ${-depth[1]}`} key={index} />;
      })}
    </g>
  );
}

function Block({ base, depth, height, paint, tone, width, x }: { base: number; depth: Depth; height: number; paint: (name: string) => string; tone: Tone; width: number; x: number }) {
  const y = base - height;
  return <Solid bottom={[[x, base], [x + width, base]]} depth={depth} paint={paint} tone={tone} top={[[x, y], [x + width, y]]} />;
}

const MINI = { height: 158, left: 20, right: 6, width: 260 } as const;

export function MiniRamp({ highest, label, valueAt, years }: { highest: number; label: string; valueAt: (year: number) => number; years: number }) {
  const { height, left, right, width } = MINI;
  const depth: Depth = [16, 11];
  const base = height - 10;
  const top = sample(years, (year) => left + ((width - left - right) * year) / years, (year) => base - ((base - depth[1] - 4) * valueAt(year)) / (highest || 1));
  return (
    <Scene height={height} label={label} width={width}>
      {(paint) => (
        <>
          <Grid bottom={base} columns={4} left={left} right={width - right} top={depth[1] + 4} />
          <FloorShadow depth={depth} from={left} paint={paint} to={width - right} y={base} />
          <Solid bottom={top.map(([px]): Point => [px, base])} depth={depth} paint={paint} tone="green" top={top} />
          <YearSeams depth={depth} points={top} years={years} />
        </>
      )}
    </Scene>
  );
}

export function MiniSteps({ highest, label, valueAt, years }: { highest: number; label: string; valueAt: (year: number) => number; years: number }) {
  const { height, left, right, width } = MINI;
  const count = Math.min(Math.max(Math.round(years), 1), 10);
  const slot = (width - left - right) / count;
  const depth: Depth = [Math.min(12, slot * 0.34), Math.min(9, slot * 0.26)];
  const base = height - 10;
  const scale = (value: number) => ((base - 15) * value) / (highest || 1);
  return (
    <Scene height={height} label={label} width={width}>
      {(paint) => (
        <>
          <Grid bottom={base} columns={4} left={left} right={width - right} top={15} />
          <FloorShadow depth={depth} from={left} paint={paint} to={width - right} y={base} />
          {Array.from({ length: count }, (_, index) => (
            <Block base={base} depth={depth} height={scale(valueAt((years * (index + 1)) / count))} key={index} paint={paint} tone="stone" width={slot * 0.86} x={left + slot * index + slot * 0.14} />
          ))}
        </>
      )}
    </Scene>
  );
}
