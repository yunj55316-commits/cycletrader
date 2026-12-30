import type { NetworkId } from "../launch/types";

/** Chain glyphs drawn in a 100×100 box, shared by the SVG emblems and the 3D intro. */
export const GLYPHS: Record<NetworkId, string> = {
  base: "M50 22a28 28 0 1 1-27.9 31H58V47H22.1A28 28 0 0 1 50 22Z",
  solana: "M32 28H78L68 39H22ZM22 45H68L78 56H32ZM32 62H78L68 73H22Z",
  bnb: "M50 20 62 32 50 44 38 32ZM29 39 40 50 29 61 18 50ZM71 39 82 50 71 61 60 50ZM50 56 62 68 50 80 38 68ZM50 41 59 50 50 59 41 50Z",
  eth: "M50 16 72 52 50 65 28 52ZM28 58 50 71 72 58 50 86Z",
};

export const SHIELD = "M20 10H80L96 42 50 94 4 42Z";
