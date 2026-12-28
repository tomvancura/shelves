import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./components/App.tsx";
import { Visitor } from "./components/Visitor.tsx";
import { linkIn } from "./sharing.ts";
import "./style.css";

const link = linkIn(location.hash);
// A public link opened, or left, while the app is open.
addEventListener("hashchange", () => { if (linkIn(location.hash) !== link) location.reload(); });
createRoot(document.getElementById("root")!).render(<StrictMode>{link ? <Visitor link={link} /> : <App />}</StrictMode>);

if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
