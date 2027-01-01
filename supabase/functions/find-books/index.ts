// Searches Google Books for a book that Open Library couldn't match. Runs on Supabase, so the key stays off the phone.
// It also looks up all the books of a row, in Open Library first, for a photo that was read while the app is closed.
// Secret: GOOGLE_BOOKS_KEY (required).
import { lookUpAll, type Query, type Volume } from "../../../src/lookup.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

interface Item {
  id: string;
  volumeInfo?: { title?: string; subtitle?: string; authors?: string[]; publishedDate?: string; imageLinks?: { thumbnail?: string } };
}
const FIELDS = "items(id,volumeInfo(title,subtitle,authors,publishedDate,imageLinks/thumbnail))";

// Counts a search for the Costs page. If that fails, the search goes on all the same.
async function count() {
  try {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/record_search`, {
      method: "POST",
      signal: AbortSignal.timeout(2000),
      headers: { apikey: JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  } catch (e) {
    console.error("Search not counted", e);
  }
}

const LOOKING = 50_000; // milliseconds for a whole row, which usually takes 10 to 20 seconds. The caller may have less
// Asks Google Books, a second time if it has trouble. Fails if it still has.
async function search(q: string, key: string): Promise<Volume[]> {
  // Google can't tell which country a server is in and refuses without one. It only affects what is for sale.
  const params = new URLSearchParams({ q, country: "US", printType: "books", maxResults: "20", fields: FIELDS });
  // Counted while Google answers, so it adds no wait.
  const ask = async () => {
    const counted = count();
    try {
      return await fetch(`https://books.googleapis.com/books/v1/volumes?${params}`, { headers: { "X-Goog-Api-Key": key }, signal: AbortSignal.timeout(5000) });
    } finally {
      await counted;
    }
  };
  let res = await ask();
  if (res.status >= 500) res = await ask();
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const { items = [] } = await res.json() as { items?: Item[] };
  return items.map(({ id, volumeInfo: v = {} }) => ({
    id, title: v.title ?? "", subtitle: v.subtitle ?? "", authors: v.authors ?? [], date: v.publishedDate ?? "", cover: !!v.imageLinks?.thumbnail,
  }));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  // The database checks who is calling. Only approved people can use up the day's searches.
  const gate = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/my_access`, {
    method: "POST",
    headers: {
      apikey: req.headers.get("apikey") ?? "",
      Authorization: req.headers.get("Authorization") ?? "",
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (!gate.ok) return reply({ error: "Sign in again to look up books." }, 401);
  if ((await gate.json())?.access !== "approved") return reply({ error: "This account isn’t approved." }, 403);

  const key = Deno.env.get("GOOGLE_BOOKS_KEY");
  if (!key) return reply({ error: "Google Books isn’t set up." }, 503);

  const { q, books, within } = await req.json().catch(() => ({})) ?? {};
  if (Array.isArray(books)) {
    const ok = books.length <= 120 && books.every((b) => [b?.title, b?.author].every((s) => typeof s === "string" && s.length < 400));
    return ok ? reply({ looks: await lookUpAll(books as Query[], (q) => search(q, key), Math.min(LOOKING, Number(within) || LOOKING)) }) : reply({ error: "Send up to 120 books." }, 400);
  }
  if (typeof q !== "string" || !q.trim() || q.length > 400) return reply({ error: "Send a title to look for." }, 400);

  try {
    return reply({ volumes: await search(q, key) });
  } catch (e) {
    console.error("Google Books", e);
    return reply({ error: "Google Books couldn’t be reached." }, 502);
  }
});
