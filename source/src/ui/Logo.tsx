import { BRAND } from "./brand";

export default function Logo({ className = "" }: { className?: string }) {
  return <img className={className} src={BRAND} alt="Crypto Junkie" />;
}
