// Everything that talks to Supabase.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.ts";
import type { Backend, Change, Reading, Shelf, Shelves } from "./types.ts";

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce" } });
// The answer, or its error thrown.
function must<R extends { data: unknown; error: unknown }>({ data, error }: R) {
  if (error) throw error;
  return data as Extract<R, { error: null }>["data"];
}
const photos = () => sb.storage.from("shelves");
const base64 = (blob: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(",")[1]);
  r.onerror = no;
  r.readAsDataURL(blob);
});

const currentUser = async () => must(await sb.auth.getSession()).session?.user ?? null;
const urls = new Map<string, { url: string; until: number }>(); // links last an hour; reuse them for 50 minutes

async function read(body: object): Promise<Reading[]> {
  const { data, error } = await sb.functions.invoke("read-spines", { body });
  if (!error) return data.books;
  const told = await error.context?.json?.().catch(() => null);
  throw new Error(told?.error || "The photo reader couldn’t be reached.");
}

export const backend: Backend = {
  configured: !SUPABASE_URL.includes("YOUR-PROJECT"),
  currentUser,
  signIn: async () => must(await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } },
  })),
  signOut: () => sb.auth.signOut({ scope: "local" }),
  isApproved: async () => must(await sb.rpc("is_approved")) === true,

  async loadShelves() {
    const rows = must(await sb.from("shelves").select("id, room, bookcase, shelf, photo, books").order("id").limit(1000));
    return Object.fromEntries((rows as (Shelf & { id: string })[]).map(({ id, ...s }) => [id, s])) satisfies Shelves;
  },
  saveShelf: async (id, s) => must(await sb.from("shelves").upsert({
    id, room: s.room, bookcase: s.bookcase, shelf: s.shelf, photo: s.photo, books: s.books, updated_at: new Date().toISOString(),
  })),
  removeShelf: async id => must(await sb.from("shelves").delete().eq("id", id)),

  async loadChanges(count, olderThan) {
    const newest = sb.from("shelf_changes").select("id, at:changed_at, before, after").order("id", { ascending: false }).limit(count);
    return must(await (olderThan ? newest.lt("id", olderThan) : newest)) as Change[];
  },

  async savePhoto(blob) {
    const path = `${(await currentUser())!.id}/${crypto.randomUUID()}.jpg`;
    must(await photos().upload(path, blob, { contentType: "image/jpeg" }));
    return path;
  },
  async tidyPhotos() {
    const unused = must(await sb.rpc("unused_photos")) as string[];
    if (unused.length) must(await photos().remove(unused.slice(0, 1000)));
  },
  async photoUrl(path) {
    const hit = urls.get(path);
    if (hit && hit.until > Date.now()) return hit.url;
    const { signedUrl: url } = must(await photos().createSignedUrl(path, 3600));
    urls.set(path, { url, until: Date.now() + 3e6 });
    return url;
  },

  readRow: async (blob, width, height) => read({ kind: "row", width, height, images: [await base64(blob)] }),
  readSpines: async blobs => read({ kind: "split", images: await Promise.all(blobs.map(base64)) }),
};
