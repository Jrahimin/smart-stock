import type { Holding, HoldingType } from "./money-types";

/** A paper on its way from a calculator to My Money. In memory only: nothing is stored or put in the address. */
export type CarriedPaper = { given?: Partial<Holding>; type: HoldingType };
let carried: CarriedPaper | null = null;

export const carryPaper = (paper: CarriedPaper) => { carried = paper; };
export const peekPaper = () => carried;
export const dropPaper = () => { carried = null; };
