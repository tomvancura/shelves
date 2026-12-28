# Shelves

Photograph a row of books, check the titles Claude reads from the spines, then find any book later.
GitHub Pages publishes the app from `docs/`. Supabase handles sign-in, books, photos and the call to Claude.

## Setup

Everything here can be done in a browser.

### 1. Supabase project
1. Create a project at supabase.com on the Free plan.
2. Open **SQL Editor**, paste all of `supabase/migrations/20261227000000_init.sql` and run it.
3. Approve yourself and anyone else, using their Google addresses in lowercase:
   ```sql
   insert into private.approved_users (email) values ('you@gmail.com'), ('friend@gmail.com');
   ```

### 2. Claude API key
1. In the Claude Console, create an API key, add a little credit and set a monthly spending limit.
2. In Supabase, open **Edge Functions > Secrets** and add `ANTHROPIC_API_KEY`.
3. In **Edge Functions**, create a function named exactly `read-spines`, paste in `supabase/functions/read-spines/index.ts` and deploy. Leave JWT verification on.

### 3. GitHub Pages
1. In Supabase, open **Project Settings > API Keys** and copy the project URL and **publishable** key into `docs/config.js`. Both are safe to publish. Never commit the Claude key or a Supabase secret key.
2. Push this folder to a public GitHub repository.
3. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**. `.github/workflows/pages.yml` then publishes `docs/` on every change to `main`.
4. Note the address, such as `https://tomvancura.github.io/shelves/`.

### 4. Google sign-in
1. In Supabase, open **Authentication > Providers > Google** and copy the callback URL.
2. In the Google Cloud console, create a project and an OAuth client of type **Web application**.
   - Authorized JavaScript origin: `https://tomvancura.github.io`
   - Authorized redirect URI: the Supabase callback URL
   - If the audience is left in testing mode, add each person as a test user.
3. Paste the client ID and secret into the Supabase Google page and turn it on.
4. Turn the **Email** provider off.
5. In **Authentication > URL Configuration**, set both the Site URL and a Redirect URL to your Pages address, including the final `/`.

Open the address on your phone, sign in, then use **Add to Home Screen**.

## Book lookup

While you review a scan, `docs/lookup.js` sends each title and author from your phone to [Open Library](https://openlibrary.org/dev/docs/api/search), a free catalogue that needs no key. If the whole title and the author agree with one record, the book gets its year, cover and a link. Otherwise you choose from up to three suggestions or keep what was read. It makes one request a second at most, as Open Library asks. Nothing is looked up for books already saved.

Year, cover and link are stored with each book in the existing `books` column, so the database needs no change. Check the matching rules with `node --test`.

## Previews

Each open pull request from a branch of this repository gets its own copy of the app at `https://tomvancura.github.io/shelves/preview/pr-<number>/`. It updates a minute or two after each push and goes away when the pull request closes. A version with a `package.json` is built first with `npm run build`, and one without is published from `docs/` as it is. If a pull request doesn't build, only its preview is missing.

A preview needs no sign-in. It uses the sample books in `docs/sample.js` instead of Supabase and Claude, still looks books up in the real Open Library, and forgets everything when reloaded, so it can't read or change a real library. Photo reading, sign-in and saving to the database therefore have to be checked on the live app. When you add a function to `docs/backend.js`, add a stand-in to `docs/sample.js`.

To run it on a computer: `python3 -m http.server -d docs`, then open `http://localhost:8000`.

## Managing it

- **Remove someone:** `delete from private.approved_users where email = 'friend@gmail.com';` They lose access at once; their data stays.
- **Daily cap:** 100 scans a person, set by `daily_limit` in `take_scan()`.
- **Model:** Claude Sonnet 5.6. Add a `CLAUDE_MODEL` secret to change it, such as `claude-opus-5-6` or `claude-haiku-5-5`.
- **Pausing:** Supabase pauses free projects after a week without use. Resume from its dashboard.
- **Backups:** the Free plan has none, so export the `shelves` table now and then.
