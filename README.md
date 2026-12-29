# Shelves

Photograph a row of books, check the titles Claude reads from the spines, then find any book later.
The app is written in React and TypeScript, with Tailwind for styling. GitHub builds it and publishes it on GitHub Pages. Supabase handles sign-in, books, photos and the call to Claude.

## Setup

Everything here can be done in a browser.

### 1. Supabase project
1. Create a project at supabase.com on the Free plan.
2. Open **SQL Editor**, paste all of the oldest file in `supabase/migrations/` and run it. Do the same, in order, with the others numbered in `.github/database/already-live.txt`. GitHub runs any later ones, once step 5 is done.
3. Approve yourself, using your Google address in lowercase. You can add everyone else in the app:
   ```sql
   insert into private.approved_users (email, manages) values ('you@gmail.com', true);
   ```

### 2. Claude API key
1. In the Claude Console, create an API key, add a little credit and set a monthly spending limit.
2. In Supabase, open **Edge Functions > Secrets** and add `ANTHROPIC_API_KEY`.
3. In **Edge Functions**, create a function named exactly `read-spines`, paste in `supabase/functions/read-spines/index.ts` and deploy. Leave JWT verification on.

### 3. GitHub Pages
1. In Supabase, open **Project Settings > API Keys** and copy the project URL and **publishable** key into `src/config.ts`. Both are safe to publish. Never commit the Claude key or a Supabase secret key.
2. Push this folder to a public GitHub repository.
3. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**. `.github/workflows/pages.yml` then builds and publishes the app on every change to `main`. If it doesn't build, the current site stays up.
4. Note the address, such as `https://<your-username>.github.io/shelves/`.
5. To use your own domain instead, as this copy does with `https://shelves.tomvancura.com/`:
   - Verify the domain in your GitHub account under **Settings > Pages**, so nobody else can claim it.
   - At your domain provider, add a `CNAME` record from the subdomain to `<your-username>.github.io`, without the repository name.
   - In the repository, open **Settings > Pages**, enter the subdomain under **Custom domain**, and turn on **Enforce HTTPS** once GitHub offers it. The github.io address then forwards to it.
   - The setting is kept by GitHub, so the repository needs no `CNAME` file.

### 4. Google sign-in
1. In Supabase, open **Authentication > Providers > Google** and copy the callback URL.
2. In the Google Cloud console, create a project and an OAuth client of type **Web application**.
   - Authorized JavaScript origin: your address without a path, such as `https://shelves.tomvancura.com`
   - Authorized redirect URI: the Supabase callback URL
   - If the audience is left in testing mode, add each person as a test user.
3. Paste the client ID and secret into the Supabase Google page and turn it on.
4. In **Authentication > URL Configuration**, set both the Site URL and a Redirect URL to the app's address, including the final `/`, such as `https://shelves.tomvancura.com/`.

### 5. Database changes
1. In Supabase, click **Connect** at the top of the project and copy the **Session pooler** address. Put the database password in place of `[YOUR-PASSWORD]`. If you don't have it, reset it in the database settings; the app doesn't use it. Letters and digits only save trouble, as other characters must be percent-encoded.
2. In the repository, open **Settings > Environments** and create one named exactly `database`.
   - Leave **Required reviewers** off: merging a pull request is the approval. Tick it if you'd rather approve each database change a second time.
   - Under **Deployment branches and tags**, choose **Selected branches and tags** and add `main`.
3. Under **Environment secrets**, add `DATABASE_URL`: the address from step 1.

Add it as an environment secret, not a repository secret, so only `main` can use it. The publishing workflow stops if the environment accepts any branch.

### 6. Emailed codes, for people without a Google account
1. In [Resend](https://resend.com/domains), add a domain of your own, such as `mail.tomvancura.com`, put the records it lists at your domain provider and wait until it says **Verified**.
2. In Resend, open **Settings > Integrations** and connect Supabase: pick the project and the domain, and send as `shelves@mail.tomvancura.com` with the name Shelves. Resend makes the key and puts it in Supabase. Never commit it or paste it anywhere else.
3. In Supabase, open **Authentication > Sign In / Providers > Email** and turn it on. Keep **Confirm email** on: without it, people could claim addresses that aren't theirs.
4. In **Authentication > Emails**, paste `supabase/templates/code.html` into both **Confirm sign up**, which goes to someone's first sign-in, and **Magic link or OTP**, which goes to every later one. Give both the subject `{{ .Token }} is your Shelves code`.

Codes come from Supabase, which allows one a minute to each address and 25 emails an hour in all. Gmail addresses are sent to Google sign-in instead, because Gmail treats `j.smith` and `jsmith` as one address and Supabase would make two accounts.

### 7. Google Books, for books Open Library doesn't have
1. In the Google Cloud console, enable the [Books API](https://console.cloud.google.com/apis/library/books.googleapis.com), then create an API key under [Credentials](https://console.cloud.google.com/apis/credentials) that is restricted to it.
2. In Supabase, open **Edge Functions > Secrets** and add it as `GOOGLE_BOOKS_KEY`. Never commit it.
3. In **Edge Functions**, create a function named exactly `find-books`, paste in `supabase/functions/find-books/index.ts` and deploy. Leave JWT verification on.

Without this the app works as before, with suggestions from Open Library only.

Open the address on your phone, sign in, then use **Add to Home Screen**.

## Book lookup

While you review a scan, `src/lookup.ts` sends each title and author from your phone to [Open Library](https://openlibrary.org/dev/docs/api/search), a free catalogue that needs no key. If the whole title and the author agree with one record, the book gets its year, cover and a link. Otherwise you choose from up to three suggestions or keep what was read. If you change a title or author, or add a book by hand, it is searched for only when you ask; otherwise it is kept as you typed it. It makes one request a second at most, as Open Library asks. Nothing is looked up for books already saved.

When Open Library doesn't seem to have a book, the `find-books` function also searches [Google Books](https://developers.google.com/books/docs/v1/using) for its title and the author's surname. That happens in the background, so Open Library's suggestions never wait for it. Up to three more suggestions appear below them. If the whole title, any years in it and the author agree with one of Google's, the book is accepted by itself, as with Open Library, unless you were already asked to choose.

- **Daily limit:** Google allows 1,000 searches a day, shared by everyone. Google isn't asked when Open Library already suggests the same title, years and author (see `covered()`), and the same book is searched for once. Putting several titles in one search was tested on 34 books and took more searches in all, because most titles still needed their own. If the day's searches are used up, only Open Library's suggestions show. The **Costs** page shows how many are used.
- **Google's rules:** its [branding rules](https://developers.google.com/books/branding) want its results kept apart and in its order, with its "Powered by Google" picture and a link for each book. Its [terms](https://developers.google.com/books/terms) don't allow charging people for the app.

Year, cover and link are stored with each book in the existing `books` column, so the database needs no change. `npm test` checks the matching rules.

## Previews

Each open pull request from a branch of this repository gets its own copy of the app at `https://shelves.tomvancura.com/preview/pr-<number>/`. It updates a minute or two after each push and goes away when the pull request closes. If a pull request doesn't build, only its preview is missing.

To see the sign-in screen, add `?signin` to the address. Nothing is emailed there, and any code works except all zeros.

To see Shelves as someone who has just joined, with no books and the tour open, add `?new` to the address.

To see the wait while a photo is read, add `?wait=25` to the address: the sample answer then takes 25 seconds.

A preview needs no sign-in. It uses the sample books in `src/sample.ts` instead of Supabase and Claude, still looks books up in the real Open Library, shows kept answers from Google Books, and forgets everything when reloaded, so it can't read or change a real library. Photo reading, sign-in and saving to the database therefore have to be checked on the live app. When you add a function to `src/backend.ts`, the type checker asks for a stand-in in `src/sample.ts`.

## Working on it

Small edits can be made on GitHub: open a pull request and look at its preview. To run the app on a computer, install [Node.js](https://nodejs.org) 22.18 or newer, then:

```
npm install      # once
npm run dev      # the app with sample books, updated as you edit
npm test         # the matching and review rules, and the database rules on a throwaway database
npm run build    # checks the types and builds into dist/
```

- `src/components/` holds the screens, starting from `App.tsx`.
- `src/review.ts` holds the steps of checking a scan, `src/books.ts` names and sorts books, and `src/photo.ts` cuts up the photo.
- `src/changes.ts` describes and undoes changes. The database records them itself, in `shelf_changes`.
- `src/changelog.ts` holds the versions and what changed in each, for the **Changelog** page.
- `src/components/Share.tsx` and `People.tsx` are the screens for sharing and approving. `Visitor.tsx` is what someone with a public link sees.
- `src/components/SignIn.tsx` and `src/signin.ts` are the sign-in screen.
- `src/style.css` holds the colours and the stone, wood, leather and brass. Layout is in Tailwind classes in the components.
- `src/sw.js` keeps the app's files on the phone, so it opens without a connection.

## Versions

Every pull request that changes something people using Shelves would notice adds a version at the top of `src/changelog.ts`, in plain words that someone who isn't a developer understands. It gets a size, and the app works out the number:

- `big`, a new way of using Shelves: 1.6.0 becomes 2.0.0
- `new`, something new to use or see: 2.0.0 becomes 2.1.0
- `small`, a fix or an improvement: 2.1.0 becomes 2.1.1

Work that nobody would notice, such as changes to publishing or to this file, gets no version. Everyone signed in can read the list under **Changelog**, at the bottom of the app.

## Managing it

- **People:** add or remove approved people under **People**, at the bottom of the app. Only addresses with `manages` set in `private.approved_users` see it, and they can't be removed there. Someone removed loses access at once, what they shared stops showing, and their books stay. Being invited to a library doesn't approve anyone.
- **Signing in:** Google or an emailed code proves an address, and the approved list decides whether it gets in. `private.address_of()` and `private.proved_address()` hold the rule. A password never counts.
- **Sharing:** the owner of a library adds people by email under **Share**. Once they are approved, viewers can look at it, and see its photos only if the owner switches that on. Editors can also change it, always see the photos, and store new ones in the owner's folder. The rule on the `shelves` table lets only the owner in. Everyone else goes through functions such as `shared_with_me()` and `save_shelf()`, which check who is asking every time. `save_shelf()` also refuses to overwrite a change the caller hasn't seen.
- **Public links:** a library with a link can be looked at by anyone who has it, without signing in. The link is the page's address with `#s/` and a random code. `public_library()` is the only function open to people who haven't signed in, and it gives the books and the name the owner chose, never photos or addresses. An approved person can keep the library as a viewer until the link is replaced or ended.
- **Costs:** the **Costs** page, at the bottom of the app and only for whoever sees **People**, lists what each scan cost and who made it, with totals for each person. The scan function notes the tokens Claude reports and works out the cost from `PRICES` in `supabase/functions/read-spines/index.ts`, so update that if prices change or you choose a model that isn't listed. Scans from before the page existed, and any that time out, aren't in it. [Claude's billing page](https://platform.claude.com/settings/billing) has the real balance.
- **Google Books searches:** the **Costs** page also shows how many of the day's 1,000 are used, and the last 30 days. Google's own figures need a signed-in Google Cloud account, so `find-books` counts each search it sends, with nothing about what was searched for or by whom. Days run from midnight Pacific time, [as Google's do](https://developers.google.com/workspace/guides/view-edit-quota-limits).
- **Daily cap:** 100 scans a person, set by `daily_limit` in `take_scan()`.
- **Model:** Claude Sonnet 5.6. Add a `CLAUDE_MODEL` secret to change it, such as `claude-opus-5-6` or `claude-haiku-5-5`.
- **Pausing:** Supabase pauses free projects after a week without use. Resume from its dashboard.
- **Undo:** every change to a row is kept for 30 days under **Recent changes**, at the bottom of the app. Photos are kept as long as a row or an undo needs them, and for at least 30 days. The app then deletes them when it is next opened. A library's record goes when its last row does, and undoing brings it back.
- **Database changes:** each is a new file in `supabase/migrations/`, and `tests/database.test.ts` runs them all.
  - **Merging is the approval.** After a merge to `main`, the publishing workflow runs any new file and publishes the app, without asking again or saving a copy of the data first.
  - So look before merging: the pull request's description says what each new file does and names anything that could delete data. The summary page of its **Check** run shows the whole file, with every line that mentions drop, delete or truncate.
  - If a file fails, the app isn't published, and the next run tries again.
  - Each file runs once, as one transaction, so one that fails changes nothing. Correct it in place and merge again. A file that is live can't be edited: add a new one. Don't write `begin;` or `commit;` in a file.
  - Don't change the live tables or functions in Supabase's own editor, or the files stop matching.
- **Backups:** there are none yet. Undo is not a backup, because it is in the same database, and Supabase's Free plan has none. Until there is one, export the `shelves` table now and then, and before a change that could delete data.
  - **TODO:** back up the database on a schedule, separately from publishing. This repository is public, so the copies must be encrypted or kept somewhere private.
