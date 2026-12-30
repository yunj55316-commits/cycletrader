// raster copy of brand.svg: smaller, and it paints the same in every browser and wallet webview
import drawn from "../assets/brand.webp";
import emblem from "../assets/mark.svg";

// The exact artwork wins over the traced vector, in either of two places:
//   1. logo.(png|jpg|webp) next to index.html: upload it, no rebuild needed
//   2. src/assets/logo.(png|jpg|webp): built into index.html
const own = Object.values(
  import.meta.glob("../assets/logo.{png,jpg,jpeg,webp}", { eager: true, import: "default" }),
)[0] as string | undefined;

/** Full lockup, with the wordmark. */
export let BRAND = own ?? drawn;
/** Emblem only, for small sizes. */
export let MARK = own ?? emblem;

const probe = (src: string) =>
  new Promise<string>((ok, no) => {
    const img = new Image();
    img.onload = () => ok(src);
    img.onerror = no;
    img.src = src;
  });

/** Call once before the first render. Gives up after 1.2s so the app never hangs on it. */
export async function loadBrand() {
  if (!location.protocol.startsWith("http")) return;
  const found = await Promise.race([
    Promise.all(["png", "jpg", "jpeg", "webp"].map((ext) => probe(`./logo.${ext}`).catch(() => undefined))).then((hits) => hits.find(Boolean)),
    new Promise<undefined>((r) => setTimeout(r, 1200)),
  ]);
  if (!found) return;
  BRAND = MARK = found;
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) {
    icon.removeAttribute("type");
    icon.href = found;
  }
}
