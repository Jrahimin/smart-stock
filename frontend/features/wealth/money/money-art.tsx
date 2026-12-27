"use client";

import Image from "next/image";

import type { HoldingType } from "./money-types";

/** Cut-out objects in public/wealth/money, one for every kind of money. */
const SIZE: Record<HoldingType, readonly [number, number]> = {
  cash: [306, 340], dps: [340, 292], fdr: [340, 326], gold: [340, 240], loan: [340, 325], other: [340, 335], property: [340, 339], sanchayapatra: [319, 340], stock: [340, 292],
};
/** Tall objects are drawn a little narrower, so all of them look the same size. */
export const fitOf = (type: HoldingType) => Math.min(1, SIZE[type][0] / SIZE[type][1]);

export const Thing = ({ className, type }: { className?: string; type: HoldingType }) => (
  <Image alt="" className={className} draggable={false} height={SIZE[type][1]} loading="eager" src={`/wealth/money/${type}.webp`} unoptimized width={SIZE[type][0]} />
);
