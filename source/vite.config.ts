import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  // the Solana libraries expect Node's "global"
  define: { global: "globalThis" },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // our own modal replaces Reown's, so its UI is left out of the bundle
      "@reown/appkit/core": path.resolve(__dirname, "src/wallet/no-appkit.ts"),
    },
  },
});
