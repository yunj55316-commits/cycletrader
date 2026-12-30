import type { LaunchStep, NetworkId } from "../launch/types";

/** Sent on window "ct-forge" to drive the launch cutscene. Display only. */
export type ForgeEvent =
  | { type: "start"; network: NetworkId; name: string; symbol: string; pair: string; logo?: string; devBuy: string; preview?: boolean }
  | { type: "step"; step: LaunchStep; tx?: string }
  | { type: "log"; text: string }
  | { type: "done"; coin: string; tx: string; bought: string }
  | { type: "error"; message: string; tx?: string };

export const forge = (detail: ForgeEvent) => window.dispatchEvent(new CustomEvent<ForgeEvent>("ct-forge", { detail }));
