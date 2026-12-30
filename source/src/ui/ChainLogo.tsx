import { NETWORKS } from "../launch/networks";
import type { NetworkId } from "../launch/types";
import { GLYPHS, SHIELD } from "./chainMarks";

/** Crypto Junkie shield in the chain's colour, with a slime drip and the chain glyph. */
export default function ChainLogo({ id, className = "" }: { id: NetworkId; className?: string }) {
  const color = NETWORKS[id].color;
  return (
    <svg className={`chain-logo ${className}`} viewBox="0 0 100 108" aria-hidden="true">
      <path d={SHIELD} fill="#10292b" stroke={color} strokeWidth="6" strokeLinejoin="round" />
      <path d="M30 70v18a5 5 0 0 0 10 0V80ZM64 74v26a4.5 4.5 0 0 0 9 0V65Z" fill={color} />
      <path d={GLYPHS[id]} fill={color} transform="translate(17 13) scale(.66)" />
      <path d="M34 11 31 1l10 5 9-6 9 6 10-5-3 10Z" fill="#c3e63c" />
    </svg>
  );
}
