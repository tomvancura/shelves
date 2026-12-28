import type { Backend } from "./types.ts";

// Previews of pull requests, and local copies, use sample books and never touch a real library.
export const PREVIEW = location.pathname.includes("/preview/") || ["localhost", "127.0.0.1"].includes(location.hostname);
export const api: Backend = PREVIEW ? (await import("./sample.ts")).sample : (await import("./backend.ts")).backend;
