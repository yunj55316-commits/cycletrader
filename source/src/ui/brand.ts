import drawn from "../assets/brand.svg";

// Put the original artwork at src/assets/logo.(png|jpg|webp) and rebuild: it replaces the redraw everywhere.
const own = Object.values(
  import.meta.glob("../assets/logo.{png,jpg,jpeg,webp}", { eager: true, import: "default" }),
)[0] as string | undefined;

export const BRAND = own ?? drawn;
