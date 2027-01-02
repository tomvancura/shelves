<p align="center">
  <a href="https://shelves.tomvancura.com"><img src="docs/images/banner.webp" alt="Shelves: photograph your bookshelves, find any book you own. Two phones show the libraries on the main screen, and one bookshelf with a book picked out." width="100%"></a>
</p>

<p align="center">
  <b><a href="https://shelves.tomvancura.com">Open Shelves</a></b>
  &nbsp;·&nbsp; <a href="#overview">Overview</a>
  &nbsp;·&nbsp; <a href="#how-to-use">How to use</a>
  &nbsp;·&nbsp; <a href="#architecture">Architecture</a>
</p>

# Overview

Shelves remembers where your books are, so you don't have to.

Take a photo of a row of books. Shelves reads the titles from the spines, looks each book up, and shows your bookshelf on the screen. Later, search for a book and it tells you exactly where to reach: *Study, bookshelf 1, row 2, book 7 from the left.*

```mermaid
flowchart LR
    A["📷 Photograph<br>a row"] --> B["👓 Shelves reads<br>the spines"] --> C["✅ You check<br>the titles"] --> D["🔎 Find any<br>book later"]
```

- **It works on your phone.** Shelves is a web page that you can add to your home screen like any other app. It works on a computer too.
- **You have the last word.** Anything Shelves isn't sure about, it asks you.
- **Your library is private.** Nobody else sees it unless you share it.
- **It's a small, personal project.** Anyone can open a public library's link, but only people approved by the person who runs Shelves can keep a library of their own.

# How to use

### Get started

1. Open [shelves.tomvancura.com](https://shelves.tomvancura.com) on your phone.
2. Sign in with Google, or with a code sent to your email. If you haven't been approved yet, ask the person who runs Shelves.
3. Add it to your home screen. On an iPhone, open it in Safari and use **Share > Add to Home Screen**. On Android, open it in Chrome and use **⋮ > Add to Home screen**.

A short tour opens the first time. Tap the question mark at the top, beside the sun or moon, to see it again.

### Add and find your books

<table>
  <tr>
    <th width="33%">1. Photograph</th>
    <th width="33%">2. Check</th>
    <th width="33%">3. Find</th>
  </tr>
  <tr>
    <td><img src="docs/images/photograph.png" alt="A photo of a bookcase, with a brass frame around its middle row"></td>
    <td><img src="docs/images/check.png" alt="A close-up of a spine that says Walden, and the matching book chosen below it"></td>
    <td><img src="docs/images/find.png" alt="A search for walden, which says the book is in the Study, bookshelf 1, row 2, book 7 from the left"></td>
  </tr>
</table>

1. **Photograph.** Open the library the row belongs to and tap the camera button, which says **Photograph a row** on a computer. For a new library, tap the dashed outline with a plus on the main screen. Drag the brass dots around one row, check which library, bookshelf and row it is, and tap **Read this row**. It takes about half a minute.
2. **Check.** Books that Shelves is sure of turn green. For each of the others, pick the right match or correct the title. If you have to pull the book out, tap **Scan the barcode on its back** instead. Shelves looks it up by its ISBN, and you tap **Use this book**. If there is no barcode or it can't be read, tap **Type the ISBN instead**. Then tap **Save row**. You can stop halfway: tap **Resume** on the main screen to carry on, on the same phone or computer.
3. **Find.** Type part of a title or an author's name, with or without accents. Tap the book to see its bookshelf, row and place, and **Show on shelf** to see it there.

**For a good photo:** get one whole row in the frame, hold the phone straight, and make sure you can read the spines yourself.

### How your books are arranged

Shelves copies the way your books really stand. A **library** is usually a room.

```mermaid
flowchart LR
    L["🏛️ Library<br><i>Study</i>"] --> B["🪵 Bookshelf<br><i>1, 2, 3…</i>"] --> R["📏 Row<br><i>counted from the top</i>"] --> K["📖 Book<br><i>counted from the left</i>"]
```

A bookshelf shows the photos you took. A row without a photo is drawn, with its books as leather spines. On a phone, the next bookshelf shows at the edge of the screen: swipe to it, or hold the dots at the bottom and slide to the one you want. On a computer, point at a book to see its details, or at a photo and click the button in its corner to see that row full screen. The book you open is lit, and the rest go dark. Its details are at the bottom of a phone, or beside the book on a larger screen.

**Floor plan**, beside **Libraries** on the main screen, shows every library as a room seen from above. Search there, and it flies to the bookshelf the book is in. Tap a bookshelf to look through its books, and a book for its details. Tap **Arrange** to move the rooms and bookshelves to where they are at home. Your plan is only yours: people you share a library with arrange their own.

<p align="center">
  <img src="docs/images/floor-plan.png" alt="The floor plan, with four libraries drawn as rooms, and their numbered bookshelves against the walls" width="280">
</p>

The **Catalogue** lists every book, by title, author, category, year or library. The numbers at the end of a line say where the book is: **2.3.14** is bookshelf 2, row 3, book 14 from the left. Tap the line for its details, or slide along the letters at the edge to get somewhere quickly.

### Check books out and in

Open a book, on its bookshelf or in the Catalogue, and tap **Borrow** when you take it away, and **Return** when it is back. While it is out it is red on the bookshelf, and its details say who has it and since when. **On loan** lists every book that is out.

It is quicker with the barcode: open the library, tap **Borrow/Return** and hold the back cover in front of the camera. If the barcode can't be read, tap **Type the ISBN instead**. Check that it found the right book and tap **Use this book**. The book is checked out, or returned if it was out, and you see where it goes. If you have two copies, or Shelves isn't sure, it shows each one on its bookshelf and you choose.

Anyone who can change a library can check its books out. People with only a public link see that a book is out, but not who has it. Photographing a row again keeps the books that are out.

### Share a library

Open a library and tap **Share**. You choose who gets in, and can change your mind at any time.

| | Looks at books | Sees photos | Changes books |
|---|:---:|:---:|:---:|
| **You** | ✅ | ✅ | ✅ |
| **An editor** | ✅ | ✅ | ✅ |
| **A viewer** | ✅ | if you allow it | – |
| **Anyone with a public link** | ✅ | – | – |

<p align="center">
  <img src="docs/images/share.png" alt="The sharing screen, with a choice of private, specific people or public, and two people added" width="280">
</p>

People you add by email also need to be approved for Shelves before they can open it. Public links work for everyone.

Libraries that others share with you appear on your main screen. To include them in a search, switch from **Yours** to **All**.

### Questions

<details>
<summary><b>A spine can't be read. What do I do?</b></summary>

Tap **Something wrong with this book?** and then **I can't make it out**. The book keeps its place on the shelf and is marked unclear. Search for "unclear" to find it again later. To decide at the end of the scan instead, tap **Later**.
</details>

<details>
<summary><b>The scan missed a book. How do I add it?</b></summary>

Tap **Add a missed book**, before you start checking or at the end, and draw its outline on the photo. Shelves reads the spine, looks the book up and puts it in its place in the row.
</details>

<details>
<summary><b>Do I have to wait while a photo is read?</b></summary>

No. Once it says you can close Shelves, the reading goes on without your phone. Open Shelves again and you are back at that row. Tap **Notify me when it's done** to be told. On an iPhone, that button is there only if you added Shelves to your Home Screen.
</details>

<details>
<summary><b>I moved some books. How do I update a row?</b></summary>

Photograph the row again and give it the same library, bookshelf and row number. Saving replaces what was there.
</details>

<details>
<summary><b>I made a mistake. Can I undo it?</b></summary>

Yes, for 30 days. Tap **You**, then **Recent changes**.
</details>

<details>
<summary><b>Can I get my books out as a file?</b></summary>

Yes. Open any library you can see, your own or someone else's, and tap **Download**. For all of them at once, tap **You**, then **Download all books**. You get a ZIP file with the photos of the rows and a list of the books and where they stand. The list is a CSV file, which Excel, Numbers and Google Sheets open as a table. On a phone, choose where to save or send the file. You get someone else's photos only if you can see them in Shelves, so never from a public link.
</details>

<details>
<summary><b>Where do my photos and titles go?</b></summary>

The part of the photo that you frame is sent to Claude, the AI that reads the spines, and stored privately with your library. Titles and authors are sent to Open Library, and sometimes to Google Books, to find the right book. They aren't told whose library it is.
</details>

<details>
<summary><b>What's new?</b></summary>

Tap **You**, then **What’s new**.
</details>

# Architecture

Shelves is a static web app with no server of its own. The app runs in the browser, and Supabase does what needs a login or a secret key.

```mermaid
flowchart TB
    subgraph phone["📱 Browser"]
        app["The app<br>React, TypeScript, Tailwind"]
    end
    pages["GitHub Pages<br>serves the app's files"]
    subgraph supabase["Supabase"]
        auth["Sign-in<br>Google or emailed code"]
        db[("Postgres<br>books, sharing, history")]
        photos[("Storage<br>row photos")]
        read["read-spines<br>function"]
        find["find-books<br>function"]
    end
    claude["Claude"]
    ol["Open Library"]
    gb["Google Books"]

    pages --> app
    app --> auth
    app --> db
    app --> photos
    app --> read --> claude
    app --> ol
    app --> find --> gb
    read -. "if the app is closed" .-> find
    find -.-> ol
```

The two functions exist to keep the Claude and Google Books keys off the phone. Open Library needs no key, so the app asks it directly, except when a row is read while the app is closed.

Each photo is stored with a small copy, about a tenth of its size, named `.small.jpg`. A bookshelf shows the small copies first, and fetches a full photo once its row is on the screen. A photo from before this gets its small copy when its owner next looks at it.

### What happens in a scan

```mermaid
sequenceDiagram
    actor You
    participant App
    participant RS as read-spines
    participant Claude
    participant OL as Open Library
    participant GB as Google Books<br>(via find-books)
    participant DB as Supabase

    You->>App: Photo, framed to one row
    App->>RS: The framed part
    RS->>DB: Approved, and under the daily limit?
    RS-->>App: It has arrived, you can close the app
    RS->>Claude: Read every spine
    Claude-->>RS: Titles, authors, categories, positions
    RS->>DB: The list of books
    App->>DB: Is it there yet?
    DB-->>App: The list of books
    opt Nobody came for it
        RS->>GB: Look up every book, in both catalogues
        RS->>You: A notification, if you asked for one
    end
    App->>OL: Look up the titles and authors
    opt Not found there
        App->>GB: Look up this one
    end
    App->>You: Ask about the uncertain ones
    You->>App: Save row
    App->>DB: Photo and books
```

A book is accepted by itself only when **the whole title and the author agree** with a catalogue, or when no author was read and the two catalogues suggest **only one book** between them. Otherwise you choose. The rules are in [`src/lookup.ts`](src/lookup.ts) and [`src/review.ts`](src/review.ts), and `npm test` checks them.

<details>
<summary><b>More about reading in the background</b></summary>

- **The app makes up an id** for each photo and keeps the photo on the phone until its books are there. When it opens again it asks about that id in `private.readings`, and sends the photo again only if it never arrived. The same id is read only once.
- **Notifications** are standard Web Push, straight from `read-spines` to the browser's own push service, encrypted for that phone. The keys that sign them are made the first time and kept in `private.push_keys`. On an iPhone they work only once Shelves is on the Home Screen.
- **Looked up before you are told:** if the app hasn't come for the books within a few seconds, `read-spines` has `find-books` look them all up, with the same code as the app (`src/lookup.ts`), and only then sends the notification. If that fails or takes too long, you are told anyway and the app looks up the rest.
- **Nobody is told twice:** an open app fetches the books within a few seconds, and then no notification is sent.
- Supabase's Free plan stops a function after 150 seconds. A reading without an answer after three minutes counts as failed.
</details>

<details>
<summary><b>More about the book lookup</b></summary>

- **Open Library** gets one request a second at most, as it asks. Books are searched for ten at a time, and those not found again with looser searches, five at a time. A match adds the year, a cover and a link. If you change a title or author, or add a book by hand, it is searched for only when you ask. Books already saved are never looked up.
- **Google Books** is asked in the background, so Open Library's suggestions never wait for it. If the title, any years in it and the author agree, the book is accepted by itself, unless you were already asked to choose.
- **No author on the spine:** the only suggestion is accepted, and its author filled in. If a catalogue that was asked doesn't answer, you choose.
- **By ISBN:** the barcode is read on the phone, with [zxing-wasm](https://github.com/Sec-ant/zxing-wasm), and only its number is sent. It can also be typed, and a 10-digit ISBN is turned into its 13-digit form. Open Library is asked first, then Google Books. Once you confirm the book, it is accepted whatever was read from the spine.
- **Google's daily limit** is 1,000 searches, shared by everyone. It isn't asked when Open Library already suggests the same title, years and author (see `covered()`), and the same book is searched for once. Putting several titles in one search was tested on 34 books and took more searches in all. If the day's searches run out, only Open Library's suggestions show.
- **Google's rules:** its [branding rules](https://developers.google.com/books/branding) want its results kept apart and in its order, with its "Powered by Google" picture and a link for each book. Its [terms](https://developers.google.com/books/terms) don't allow charging people for the app.
- **Where it is stored:** year, cover and link are kept with each book in the `books` column. Only the cover's number is stored, never the picture.
</details>

### Data

One line in `shelves` is one row of books. Its books are a JSON list, from left to right.

```mermaid
erDiagram
    libraries ||--o{ shelves : "has rows"
    libraries ||--o{ library_viewers : "is shared with"
    libraries ||--o| library_links : "may have a public link"
    shelves ||--o{ shelf_changes : "is recorded in"

    libraries {
        uuid owner_id
        text name
        boolean viewers_see_photos
    }
    shelves {
        text room
        int bookcase
        int shelf
        text photo
        jsonb books
    }
    library_viewers {
        text email
        text role "viewer or editor"
    }
    library_links {
        text link
        text shown_as
    }
    shelf_changes {
        uuid changed_by
        jsonb before
        jsonb after
    }
```

- **Access is decided in the database**, never in the app. Row-level security lets only the owner touch `shelves`. Everyone else goes through functions such as `shared_with_me()` and `save_shelf()`, which check who is asking every time.
- **`approved_users`** says who may use Shelves at all. Tables that only functions may read are in the `private` schema.
- **History writes itself.** A trigger fills `shelf_changes`, which is what Undo uses.

### Find your way around

```
src/
├── components/     the screens, starting from App.tsx
├── api.ts          picks the real backend, or sample books in previews
├── backend.ts      everything that talks to Supabase
├── sample.ts       its stand-in, with made-up books
├── review.ts       the steps of checking a scan
├── reading.ts      has a photo read, also while the app is closed
├── notices.ts      notifications on this device
├── kept.ts         keeps a photo being read, or an unfinished check, on the phone
├── lookup.ts       finds books in Open Library and Google Books
├── barcode.ts      reads the barcode on a back cover
├── checkout.ts     checks books out and in
├── books.ts        names and sorts books
├── when.ts         writes dates
├── plan.ts         where rooms and bookshelves stand on the floor plan
├── place.ts        the web address of each screen
├── photo.ts        cuts up the photo, and makes its small copy
├── export.ts       the file that Download gives, with zip.ts
├── changelog/      what changed in each version, one file each
├── changelog.ts    puts them in order and numbers them
├── style.css       the stone, wood, leather and brass
└── sw.js           keeps the app's files on the phone, to open offline, and shows notifications
supabase/
├── functions/      read-spines and find-books
├── migrations/     every database change, in order
└── templates/      the sign-in email
tests/              the rules, and the database on a throwaway copy
```

### Work on it

Install [Node.js](https://nodejs.org) 22.18 or newer, then:

```sh
npm install      # once
npm run dev      # the app with sample books, updated as you edit
npm test         # the matching, review and database rules
npm run build    # checks the types and builds into dist/
```

You need no account or key: a local copy uses sample books and never touches a real library. When you add a function to `backend.ts`, the type checker asks for a stand-in in `sample.ts`. For a small edit, you can skip all this and open a pull request on GitHub.

### From pull request to live

```mermaid
flowchart LR
    pr["Pull request"] --> check["Check<br>types, tests, build"]
    pr --> preview["Preview<br>/preview/pr-number/"]
    check --> merge{"Merge<br>to main"}
    preview --> merge
    merge --> mig["Run new<br>database changes"] --> live["Publish the app"]
```

> [!WARNING]
> **Merging is the approval.** New files in `supabase/migrations/` run on the live database straight after a merge, and there are no backups yet. Read [Database changes](docs/running.md) first. Changes to the two functions are not published by a merge: deploy them in Supabase.

Each pull request from a branch of this repository gets a preview at `https://shelves.tomvancura.com/preview/pr-<number>/`, a minute or two after each push. It looks books up in the real Open Library, but uses sample books and forgets everything when reloaded. So **photo reading, sign-in and saving have to be checked on the live app.**

| Add to a preview's address | To see |
|---|---|
| `?new` | Shelves as someone who has just joined, with the tour open |
| `?signin` | The sign-in screen. Any code works except all zeros |
| `?dots` | Signing in to a Gmail address whose libraries are under other dots |
| `?wait=25` | The wait while a photo is read, for 25 seconds |
| `?slow` | Full photos that take 3 seconds to arrive, with their small copies first |
| `?missed` | A scan that leaves out the third book, to outline it by hand |

If people using Shelves would notice your change, add a file to [`src/changelog/`](src/changelog), in words that someone who isn't a developer understands. Don't edit the files that are there: with one file per change, pull requests don't conflict. Name it by the date and time now in UTC and a few words, such as `2026-12-31-1430-search-by-colour.json`:

```json
{
  "size": "small",
  "title": "Search by colour",
  "notes": ["Type a colour to find books with a spine like it."]
}
```

The newest file name is the newest version, and the app works out its number from its size: `big` for a new way of using Shelves, `new` for something new to use or see, `small` for a fix or an improvement.

### Go deeper

- **[Setting up your own copy](docs/setup.md):** Supabase, Claude, GitHub Pages, sign-in and the rest, step by step.
- **[Running Shelves](docs/running.md):** approving people, costs, limits, database changes and backups.
