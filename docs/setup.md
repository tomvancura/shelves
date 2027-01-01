# Setting up your own copy

Everything here can be done in a browser. It takes seven steps, and the last two are optional. For what the parts are, see [Architecture](../README.md#architecture).

## 1. Supabase project
1. Create a project at supabase.com on the Free plan.
2. Open **SQL Editor**, paste all of the oldest file in `supabase/migrations/` and run it. Do the same, in order, with the others numbered in `.github/database/already-live.txt`. GitHub runs any later ones, once step 5 is done.
3. Approve yourself, using your Google address in lowercase. You can add everyone else in the app:
   ```sql
   insert into private.approved_users (email, manages) values ('you@gmail.com', true);
   ```

## 2. Claude API key
1. In the Claude Console, create an API key, add a little credit and set a monthly spending limit.
2. In Supabase, open **Edge Functions > Secrets** and add `ANTHROPIC_API_KEY`.
3. In **Edge Functions**, create a function named exactly `read-spines`, paste in `index.ts` from `supabase/functions/read-spines/`, add `push.ts` from the same folder as a second file, and deploy. Leave JWT verification on.

## 3. GitHub Pages
1. In Supabase, open **Project Settings > API Keys** and copy the project URL and **publishable** key into `src/config.ts`. Both are safe to publish. Never commit the Claude key or a Supabase secret key.
2. Push this folder to a public GitHub repository.
3. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**. `.github/workflows/pages.yml` then builds and publishes the app on every change to `main`. If it doesn't build, the current site stays up.
4. Note the address, such as `https://<your-username>.github.io/shelves/`.
5. To use your own domain instead, as this copy does with `https://shelves.tomvancura.com/`:
   - Verify the domain in your GitHub account under **Settings > Pages**, so nobody else can claim it.
   - At your domain provider, add a `CNAME` record from the subdomain to `<your-username>.github.io`, without the repository name.
   - In the repository, open **Settings > Pages**, enter the subdomain under **Custom domain**, and turn on **Enforce HTTPS** once GitHub offers it. The github.io address then forwards to it.
   - The setting is kept by GitHub, so the repository needs no `CNAME` file.

## 4. Google sign-in
1. In Supabase, open **Authentication > Providers > Google** and copy the callback URL.
2. In the Google Cloud console, create a project and an OAuth client of type **Web application**.
   - Authorized JavaScript origin: your address without a path, such as `https://shelves.tomvancura.com`
   - Authorized redirect URI: the Supabase callback URL
   - If the audience is left in testing mode, add each person as a test user.
3. Paste the client ID and secret into the Supabase Google page and turn it on.
4. In **Authentication > URL Configuration**, set both the Site URL and a Redirect URL to the app's address, including the final `/`, such as `https://shelves.tomvancura.com/`.

## 5. Database changes
1. In Supabase, click **Connect** at the top of the project and copy the **Session pooler** address. Put the database password in place of `[YOUR-PASSWORD]`. If you don't have it, reset it in the database settings; the app doesn't use it. Letters and digits only save trouble, as other characters must be percent-encoded.
2. In the repository, open **Settings > Environments** and create one named exactly `database`.
   - Leave **Required reviewers** off: merging a pull request is the approval. Tick it if you'd rather approve each database change a second time.
   - Under **Deployment branches and tags**, choose **Selected branches and tags** and add `main`.
3. Under **Environment secrets**, add `DATABASE_URL`: the address from step 1.

Add it as an environment secret, not a repository secret, so only `main` can use it. The publishing workflow stops if the environment accepts any branch.

## 6. Emailed codes, for people who don't use Google sign-in
1. In [Resend](https://resend.com/domains), add a domain of your own, such as `mail.tomvancura.com`, put the records it lists at your domain provider and wait until it says **Verified**.
2. In Resend, open **Settings > Integrations** and connect Supabase: pick the project and the domain, and send as `shelves@mail.tomvancura.com` with the name Shelves. Resend makes the key and puts it in Supabase. Never commit it or paste it anywhere else.
3. In Supabase, open **Authentication > Sign In / Providers > Email** and turn it on. Keep **Confirm email** on: without it, people could claim addresses that aren't theirs. Set **Email OTP Length** to 6.
4. In **Authentication > Emails**, paste `supabase/templates/code.html` into both **Confirm sign up**, which goes to someone's first sign-in, and **Magic link or OTP**, which goes to every later one. Give both the subject `{{ .Token }} is your Shelves code`.

An iPhone can offer the code above its keyboard when the email arrives in Apple's Mail app (iOS 17 or later). It has to be an account that is set up in Mail: codes that only arrive in another app, such as Gmail's, have to be copied. Apple doesn't document which emails it recognizes, so the subject and the first line both say plainly what the code is. Try it on a real iPhone after changing either.

Codes come from Supabase, which allows one a minute to each address and 25 emails an hour in all. Gmail treats `j.smith` and `jsmith` as one address, but Supabase makes two accounts. If someone signs in to an empty one while their libraries are in the other, the app signs them out and asks them to use that address.

## 7. Google Books, for books Open Library doesn't have
1. In the Google Cloud console, enable the [Books API](https://console.cloud.google.com/apis/library/books.googleapis.com), then create an API key under [Credentials](https://console.cloud.google.com/apis/credentials) that is restricted to it.
2. In Supabase, open **Edge Functions > Secrets** and add it as `GOOGLE_BOOKS_KEY`. Never commit it.
3. In **Edge Functions**, create a function named exactly `find-books`, paste in `supabase/functions/find-books/index.ts`, add `lookup.ts` and `authors.ts` from `src/` as further files, change `../../../src/lookup.ts` at the top to `./lookup.ts`, and deploy. Leave JWT verification on.

Without this the app works as before, with suggestions from Open Library only.

Open the address on your phone, sign in, then use **Add to Home Screen**.
