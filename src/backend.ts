// Everything that talks to Supabase.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.ts";
import { deviceFor } from "./notices.ts";
import { shrink } from "./photo.ts";
import type { Access, Backend, Costs, People, Reading, RowState, Searches, SharedLibrary, Sharing, Shelf, Shelves, User, Visit } from "./types.ts";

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

async function currentUser(): Promise<User | null> {
  const user = must(await sb.auth.getSession()).session?.user;
  return user ? { id: user.id, email: user.email, name: user.user_metadata.full_name ?? user.user_metadata.name } : null;
}
const urls = new Map<string, { url: string | null; until: number }>(); // links last an hour; reuse them for 50 minutes
const smallOf = (path: string) => path.replace(/\.jpg$/, ".small.jpg"); // the database's rules for photos know this name too

type Rows = (Shelf & { id: string })[];
const byId = (rows: Rows): Shelves => Object.fromEntries(rows.map(({ id, ...s }) => [id, s]));
const call = async <T>(name: string, args?: object) => must(await sb.rpc(name, args)) as T;

// The books, or nothing if they are still being read. An error from the server itself is marked "told".
async function read(body: object): Promise<Reading[] | null> {
  const { data, error } = await sb.functions.invoke("read-spines", { body });
  if (!error) return data.books ?? null;
  const told = await error.context?.json?.().catch(() => null);
  throw Object.assign(new Error(told?.error || "The photo reader couldn’t be reached."), { told: !!told?.error });
}

export const backend: Backend = {
  configured: !SUPABASE_URL.includes("YOUR-PROJECT"),
  currentUser,
  signIn: async () => must(await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } },
  })),
  sendCode: async email => must(await sb.auth.signInWithOtp({ email })),
  useCode: async (email, token) => must(await sb.auth.verifyOtp({ email, token, type: "email" })),
  signOut: () => sb.auth.signOut({ scope: "local" }),
  access: () => call<Access>("my_access"),

  async loadShelves() {
    const rows = must(await sb.from("shelves").select("id, room, bookcase, shelf, photo, books, version:updated_at").order("id").limit(1000));
    return byId(rows as Rows);
  },
  saveShelf: ({ library, id, version }, s) => call("save_shelf", {
    library: library ?? null, id: id ?? null, room: s.room, bookcase: s.bookcase, shelf: s.shelf, photo: s.photo, books: s.books, seen: version ?? null,
  }),
  removeShelf: ({ library, id, version }) => call("remove_shelf", { library: library ?? null, id, seen: version }),
  restoreShelf: async (id, s) => must(await (s
    ? sb.from("shelves").upsert({ id, room: s.room, bookcase: s.bookcase, shelf: s.shelf, photo: s.photo, books: s.books, updated_at: new Date().toISOString() })
    : sb.from("shelves").delete().eq("id", id))),
  loadChanges: (count, older_than) => call("my_changes", { count, older_than }),

  async loadPlan() {
    const [saved] = must(await sb.from("floor_plans").select("plan"));
    return saved?.plan ?? {};
  },
  savePlan: async plan => must(await sb.from("floor_plans").upsert({ user_id: (await currentUser())!.id, plan, updated_at: new Date().toISOString() })),

  async savePhoto(blob, folder) {
    const path = `${folder ?? (await currentUser())!.id}/${crypto.randomUUID()}.jpg`;
    await Promise.all([
      photos().upload(path, blob, { contentType: "image/jpeg" }).then(must),
      backend.addSmall(path, blob).catch(() => {}), // the photo will do without it
    ]);
    return path;
  },
  async addSmall(path, photo) {
    must(await photos().upload(smallOf(path), await shrink(photo), { contentType: "image/jpeg" })); // fails if there is one already
    urls.delete(smallOf(path));
  },
  async tidyPhotos() {
    const unused = await call<string[]>("unused_photos");
    if (unused.length) must(await photos().remove(unused.slice(0, 1000)));
  },
  async photoUrl(path, small) {
    const name = small ? smallOf(path) : path, hit = urls.get(name);
    if (hit && hit.until > Date.now()) return hit.url;
    const both = [path, smallOf(path)]; // one request for the two links
    must(await photos().createSignedUrls(both, 3600)).forEach((s, i) => urls.set(both[i], { url: s.error ? null : s.signedUrl, until: Date.now() + 3e6 }));
    const { url } = urls.get(name)!;
    if (url || small) return url;
    urls.delete(name);
    throw new Error("The photo isn’t there.");
  },
  // Asked for each time, because a link would go on working after sharing stops.
  async sharedPhotoUrl(path, small) {
    const { data, error } = await photos().download(small ? smallOf(path) : path);
    if (error && small) return null;
    return URL.createObjectURL(must({ data, error })!);
  },

  loadSharing: () => call<Sharing[]>("my_sharing"),
  loadShared: async () => (await call<(Omit<SharedLibrary, "shelves"> & { rows: Rows })[]>("shared_with_me")).map(({ rows, ...l }) => ({ ...l, shelves: byId(rows) })),
  share: (library, emails, role) => call("share_library", { library, emails, role }),
  setRole: (library, person, role) => call("set_role", { library, person, role }),
  endLibrary: library => call("end_library", { library }),
  stopSharing: (library, person) => call("stop_sharing", { library, person }),
  publish: (library, shown_as) => call("publish_library", { library, shown_as }),
  endLink: (library, renew) => call("end_link", { library, renew }),
  async visit(link) {
    const seen = await call<(Omit<Visit, "shelves"> & { rows: Rows }) | null>("public_library", { link });
    if (!seen) return null;
    const { rows, ...visit } = seen;
    return { ...visit, shelves: byId(rows) };
  },
  keepLibrary: link => call<string>("keep_library", { link }),
  showPhotos: (library, shown) => call("show_photos", { library, shown }),
  openedLibrary: library => call("opened_library", { library }),
  leaveLibrary: library => call("leave_library", { library }),
  loadPeople: () => call<People>("people"),
  approve: (person, approved) => call("approve_person", { person, approved }),
  loadCosts: (count, older_than) => call<Costs>("scan_costs", { count, older_than }),
  loadSearches: () => call<Searches>("search_usage"),

  async findBooks(q) {
    const { data, error } = await sb.functions.invoke("find-books", { body: { q } });
    if (error) throw error;
    return data.volumes;
  },
  startRow: async (scan, blob, width, height) => read({ kind: "row", scan, width, height, images: [await base64(blob)], push: await deviceFor().catch(() => null) }),
  rowState: scan => call<RowState>("my_reading", { scan }),
  cancelRow: scan => call("cancel_reading", { scan }),
  async notifyRow(scan) {
    const push = await deviceFor(() => call<string | null>("notify_reading"));
    if (push) await call("notify_reading", { scan, push });
  },
  readSpines: async blobs => (await read({ kind: "split", images: await Promise.all(blobs.map(base64)) }))!,
};
