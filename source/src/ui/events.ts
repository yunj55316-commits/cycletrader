/** Display events sent by the engine and the simulator on window "ct-cut". */
export type CutType = "start" | "load" | "approve" | "buy" | "pulse" | "sell" | "cycle" | "done" | "stopped" | "error";

export type CutData = {
  type: CutType; sym?: string; quote?: string; n?: number; cycles?: number; amount?: string; limit?: string;
  tx?: string; sim?: boolean; price?: string; liquidity?: string; routerOk?: boolean; token?: string; message?: string;
};
