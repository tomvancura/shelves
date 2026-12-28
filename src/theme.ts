// Light or dark. The app follows the device until someone chooses, and the choice is remembered on that device only.
import { useSyncExternalStore } from "react";

const root = document.documentElement, device = matchMedia("(prefers-color-scheme: dark)"), watching = new Set<() => void>();
const isDark = () => root.dataset.theme ? root.dataset.theme === "dark" : device.matches;

export function useDark() {
  return useSyncExternalStore(changed => {
    watching.add(changed);
    device.addEventListener("change", changed);
    return () => { watching.delete(changed); device.removeEventListener("change", changed); };
  }, isDark);
}
export function setDark(dark: boolean) {
  root.dataset.theme = dark ? "dark" : "light";
  // index.html reads this before the page is drawn. If storage is off, the choice lasts until the page reloads.
  try { localStorage.setItem("shelves-theme", root.dataset.theme); } catch { /* nothing to do */ }
  watching.forEach(changed => changed());
}
