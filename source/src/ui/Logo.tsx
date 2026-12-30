import { BRAND, MARK } from "./brand";

/** `full` includes the wordmark; without it only the emblem is drawn. */
export default function Logo({ className = "", full = false }: { className?: string; full?: boolean }) {
  return <img className={className} src={full ? BRAND : MARK} alt="Crypto Junkie" />;
}
