// Everything that talks to Supabase.
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

export const configured = !SUPABASE_URL.includes("YOUR-PROJECT");
const sb = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce" } }) : null;
const must = ({ data, error }) => { if (error) throw error; return data; };
const photos = () => sb.storage.from("shelves");
const base64 = blob => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.split(",")[1]);
  r.onerror = no;
  r.readAsDataURL(blob);
});

export const currentUser = async () => must(await sb.auth.getSession()).session?.user ?? null;
export const signIn = async () => must(await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } }));
export const signOut = () => sb.auth.signOut({ scope: "local" });
export const isApproved = async () => must(await sb.rpc("is_approved")) === true;

export async function loadShelves() {
  const rows = must(await sb.from("shelves").select("id, room, bookcase, shelf, photo, books").order("id").limit(1000));
  return Object.fromEntries(rows.map(({ id, ...s }) => [id, s]));
}
export const saveShelf = async (id, s) => must(await sb.from("shelves").upsert({ id, room: s.room, bookcase: s.bookcase, shelf: s.shelf, photo: s.photo, books: s.books, updated_at: new Date().toISOString() }));
export const removeShelf = async id => must(await sb.from("shelves").delete().eq("id", id));

export async function savePhoto(blob) {
  const path = `${(await currentUser()).id}/${crypto.randomUUID()}.jpg`;
  must(await photos().upload(path, blob, { contentType: "image/jpeg" }));
  return path;
}
export const removePhoto = path => photos().remove([path]);
const urls = new Map(); // links last an hour; reuse them for 50 minutes
export async function photoUrl(path) {
  const hit = urls.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { signedUrl: url } = must(await photos().createSignedUrl(path, 3600));
  urls.set(path, { url, until: Date.now() + 3e6 });
  return url;
}

async function read(body) {
  const { data, error } = await sb.functions.invoke("read-spines", { body });
  if (!error) return data.books;
  const told = await error.context?.json?.().catch(() => null);
  throw new Error(told?.error || "The photo reader couldn’t be reached.");
}
export const readRow = async (blob, width, height) => read({ kind: "row", width, height, images: [await base64(blob)] });
export const readSpines = async blobs => read({ kind: "split", images: await Promise.all(blobs.map(base64)) });
