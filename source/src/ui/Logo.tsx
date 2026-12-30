import idle from "../assets/idle.webp";

// Drop your own art in src/assets/logo.(png|jpg|webp) and it replaces the drawn badge.
const custom = Object.values(
  import.meta.glob("../assets/logo.{png,jpg,jpeg,webp}", { eager: true, import: "default" }),
)[0] as string | undefined;

/** The shield badge: dripping lime rim, teal field, coin T, crown and mascot. */
export default function Logo({ className = "" }: { className?: string }) {
  if (custom) return <img className={className} src={custom} alt="Crypto Junkie" />;
  return (
    <svg className={className} viewBox="0 0 400 400" role="img" aria-label="Crypto Junkie">
      <path
        fill="#c3e63c" stroke="#10201f" strokeWidth="6" strokeLinejoin="round"
        d="M112 66H290L352 188 326 215v35c0 13-20 13-20 0v-18l-22 23v55c0 14-22 14-22 0v-31L208 334q-7 6-14 0l-56-52v30c0 14-21 14-21 0v-49l-17-17v36c0 13-20 13-20 0v-55L48 188Z"
      />
      <path fill="#1f9078" d="M121 80h160l55 108-135 130L64 188Z" />
      <path fill="#f8faf6" d="M140 108h120v32h-42v128h-36V140h-42Z" />
      <ellipse cx="200" cy="176" rx="76" ry="14" fill="none" stroke="#f8faf6" strokeWidth="9" />
      <g transform="rotate(14 252 62)">
        <path fill="#c3e63c" stroke="#10201f" strokeWidth="6" strokeLinejoin="round" d="M214 86l-4-62 24 26 18-36 18 36 24-26-4 62Z" />
        <g fill="#c3e63c" stroke="#10201f" strokeWidth="4"><circle cx="208" cy="16" r="8" /><circle cx="252" cy="5" r="8" /><circle cx="296" cy="16" r="8" /></g>
        <text x="252" y="76" textAnchor="middle" fontFamily="'Permanent Marker', cursive" fontSize="26" fill="#10201f">Dr.Mox</text>
      </g>
      <image href={idle} x="135" y="248" width="112" height="131" />
    </svg>
  );
}
