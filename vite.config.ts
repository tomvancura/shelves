import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

// Writes sw.js with the list of this build's files, so an installed app always holds one complete version.
// Films are left out: they are large, and phones ask for them in pieces, which a kept copy can't answer.
// So is the barcode reader (.wasm), which is large too, and no use without a connection to look the book up.
function serviceWorker(): Plugin {
  return {
    name: "shelves-service-worker",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter(f => f !== "index.html" && !/\.(mp4|wasm)$/.test(f)).sort();
      const copied = readdirSync("public").filter(f => !f.startsWith(".")).sort();
      const source = readFileSync("src/sw.js", "utf8");
      const version = createHash("sha256").update(source);
      for (const f of built) version.update(f); // their names change with their contents
      for (const f of copied) version.update(readFileSync(`public/${f}`));
      version.update(readFileSync("index.html"));
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: source
          .replace("__VERSION__", JSON.stringify(version.digest("hex").slice(0, 12)))
          .replace("__FILES__", JSON.stringify(["./", ...built, ...copied])),
      });
    },
  };
}

export default defineConfig({
  base: "./", // the app is served from / and, for previews, /preview/pr-<number>/
  plugins: [react(), tailwindcss(), serviceWorker()],
});
