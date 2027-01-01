// Notifications on this device. iPhones have them only once Shelves is on the Home Screen, and elsewhere there is nothing to offer.
export type Notices = "ask" | "on" | "off" | "failed";

const can = () => "Notification" in window && "PushManager" in window && "serviceWorker" in navigator;
const said = (permission: NotificationPermission): Notices => permission === "granted" ? "on" : permission === "default" ? "ask" : "off";
export const notices = (): Notices => can() ? said(Notification.permission) : "off";
// Has to come straight from a tap.
export const askToNotify = async () => said(await Notification.requestPermission());

const worker = async () => await navigator.serviceWorker?.getRegistration();
// Where this device can be sent a notification. Without a key it is only looked up, and never newly made.
export async function deviceFor(key?: () => Promise<string | null>): Promise<PushSubscriptionJSON | null> {
  const pushes = notices() === "on" && (await worker())?.pushManager;
  if (!pushes) return null;
  const known = await pushes.getSubscription(), applicationServerKey = known ? null : await key?.();
  return (known ?? (applicationServerKey ? await pushes.subscribe({ userVisibleOnly: true, applicationServerKey }) : null))?.toJSON() ?? null;
}
// Takes away what the app itself now shows.
export async function clearNotices() {
  try { for (const n of await (await worker())?.getNotifications() ?? []) n.close(); } catch { /* it can stay */ }
}
