// What changed in each version, for the Changelog page. Everyone who uses Shelves reads it, so it is written in plain words:
// what they can now do or will notice, never how it was built. Work that nobody using the app would notice is left out.
//
// To add a version, put it at the top. Its number is worked out from its size:
//   big    a new way of using Shelves   1.6.0 → 2.0.0
//   new    something new to use or see  2.0.0 → 2.1.0
//   small  a fix or an improvement      2.1.0 → 2.1.1
export type Size = "big" | "new" | "small";
export interface Release { size: Size; date: string; title: string; notes: string[] }

const RELEASES: Release[] = [
  { size: "small", date: "2026-12-31", title: "Check out from the corner", notes: [
    "The Check out and Return button is now in the bottom right corner of a book’s details, where your thumb reaches it more easily.",
  ] },
  { size: "small", date: "2026-12-31", title: "Dots clear of the home bar", notes: [
    "The dots below a bookshelf now sit a little higher, so holding them no longer gets in the way of the bar at the bottom of an iPhone’s screen.",
  ] },
  { size: "small", date: "2026-12-31", title: "Confirm a scanned book first", notes: [
    "Scan book now shows you the book it found before anything changes. Tap Use this book to check it out or return it, or Scan again if it’s the wrong one.",
  ] },
  { size: "new", date: "2026-12-31", title: "Jump to a bookshelf from the dots", notes: [
    "On a phone, press and hold the dots below a bookshelf. A small picture of every bookshelf opens above them. Slide your finger left or right to the one you want, and let go. An Android phone also gives a short buzz when they open.",
    "You can also just tap the dots, and then tap a bookshelf.",
    "The numbered buttons at the top are gone, so there is more room for your books. On a computer, drag or scroll sideways to move along the bookshelves.",
  ] },
  { size: "big", date: "2026-12-31", title: "Check books out and in", notes: [
    "Taking a book off the shelf? Open it on its bookshelf and tap Check out. It turns red there, and its details say who has it and since when. Tap Return when you put it back.",
    "Or let the barcode do it: open a library, tap Scan book and hold the back cover in front of the camera. The book is checked out, or returned if it was out, and Shelves shows you where to put it back.",
    "If you have two copies, or Shelves isn’t sure which book it is, it shows you each one on its bookshelf and you choose.",
    "To see everything that is out, open the Catalogue and tap Show checked out.",
    "Photographing a row again keeps the books that are checked out from it, so they aren’t forgotten.",
    "Libraries now always show your photos, so the switch between Drawn and Photos is gone. A row without a photo is still drawn. Books that aren’t in their row’s photo are listed under it.",
    "People with only a public link see that a book is out, but not who has it.",
  ] },
  { size: "new", date: "2026-12-30", title: "Scan a book’s barcode", notes: [
    "When you check a scan and have to pull a book out to see what it is, tap Scan the barcode on its back and hold the barcode in front of the camera.",
    "Shelves looks the book up by its ISBN and shows you what it found. Tap Use this book to accept it and go on to the next one, or Scan again if it’s the wrong one.",
    "Your browser asks once if Shelves may use the camera. The picture stays on your phone or computer.",
  ] },
  { size: "small", date: "2026-12-30", title: "Book details over the photo", notes: [
    "When a row is full screen, clicking a book now opens its details on top of the photo, right where its label was. The photo no longer moves, and there is nothing to scroll.",
    "The details stay put until you close them with the × or Esc. Then you can point at other books again. You can also click another book to go straight to it.",
  ] },
  { size: "small", date: "2026-12-30", title: "Calmer bookshelves on an iPad", notes: [
    "With an iPad or another tablet held sideways, all bookshelves now keep the same shade and size. Before, touching one darkened the others.",
    "Held upright, it still has one bookshelf in front, as on a phone. On a computer, pointing at a bookshelf still makes it stand out.",
  ] },
  { size: "new", date: "2026-12-30", title: "See a row full screen", notes: [
    "On a computer, point at the photo of a row and click the button in its top right corner. The photo opens as large as your window allows.",
    "You can point at the books there and click them, just as on the bookshelf. To close it, press Esc, or click the × or anywhere outside it.",
  ] },
  { size: "new", date: "2026-12-30", title: "Point at a book to see what it is", notes: [
    "On a computer, point at any book on a bookshelf. It lights up, and a label beside the mouse shows its cover, title, author, year and category.",
    "This works in Photos and in Drawn. Clicking a book still opens it.",
  ] },
  { size: "small", date: "2026-12-30", title: "Photos first", notes: [
    "A library now opens with the photos of its rows. To see the books drawn as leather spines, tap Drawn.",
    "A row without a photo is drawn, so there is no gap on the bookshelf any more.",
  ] },
  { size: "new", date: "2026-12-30", title: "Every screen has its own address", notes: [
    "Your browser’s Back and Forward buttons now move between the screens of Shelves. Before, Back left Shelves altogether.",
    "Reloading the page keeps you where you were: in the same library and bookshelf, or with the same search in the catalogue.",
    "You can bookmark a library, or open it in a second tab. The address only opens it for people who can already see it. To show it to others, use Share.",
    "Going back while you check a scan keeps your review, so you can resume it from the main screen.",
  ] },
  { size: "new", date: "2026-12-30", title: "Bookshelves side by side", notes: [
    "The bookshelves of a library now stand in a row, so you can see more than one at a time.",
    "On a computer they use the width of the window. Point at a bookshelf to make it stand out, drag to move along the row, or click a bookshelf’s number to bring it to the middle.",
    "On a phone one bookshelf is in front, with the next one peeking out behind it. Swipe to move between them. The dots at the bottom show which one you are on.",
    "In Photos on a computer, each photo fills its shelf, so there is no longer an empty space beside it.",
  ] },
  { size: "new", date: "2026-12-30", title: "Start a new library from the main screen", notes: [
    "After your libraries on the main screen there is now a dashed outline with a plus. Tap it to photograph the first row of a new library.",
    "Photograph a row fills in where you are. With a library open, the row goes into that library. From the main screen, it starts a new one. You can still choose another.",
  ] },
  { size: "small", date: "2026-12-30", title: "Search without the accents", notes: [
    "You can leave out accents when you search: “capek” finds Karel Čapek, “bronte” finds Charlotte Brontë and “nesbo” finds Jo Nesbø.",
    "It works the other way round too, so typing “Čapek” also finds a book saved as Capek.",
  ] },
  { size: "new", date: "2026-12-29", title: "Download your books", notes: [
    "Open any library and tap Download to get one ZIP file with the photos of its rows and a list of its books. For every library at once, tap Download all books at the bottom of the main screen.",
    "The list opens in Excel, Numbers and Google Sheets. It has each book’s title, author, category and year, and where it stands.",
    "This works for libraries that others share with you too, and for public links. You get their photos only if you can see them in Shelves.",
  ] },
  { size: "small", date: "2026-12-29", title: "Shorter sign-in codes", notes: [
    "The code we email you to sign in now has 6 digits.",
    "The email is worded so that an iPhone can more easily spot the code and offer it above the keyboard. This needs your email to be set up in Apple’s Mail app.",
  ] },
  { size: "new", date: "2026-12-29", title: "Finish checking a scan later", notes: [
    "You can stop in the middle of checking a row. Close Shelves, or tap its name at the top, and a banner on the main screen lets you resume where you left off.",
    "An unfinished review is kept on the phone or computer you started it on, one at a time. Shelves warns you before a new scan replaces it.",
  ] },
  { size: "small", date: "2026-12-29", title: "Emailed codes for Gmail too", notes: [
    "You can now sign in with a code sent to a Gmail address. Before, Gmail addresses had to use Sign in with Google, which still works.",
    "If you write your Gmail address with different dots than before, Shelves tells you which way to write it to find your libraries.",
  ] },
  { size: "small", date: "2026-12-29", title: "A brighter icon", notes: [
    "The Shelves icon has the same row of books in brighter colours, so it is easier to spot on your home screen.",
    "If your phone still shows the old one, you may have to remove Shelves from the home screen and add it again. Your books are not affected.",
  ] },
  { size: "small", date: "2026-12-29", title: "Less to check when a spine has no author", notes: [
    "When a spine doesn’t name an author and only one book is found for its title, Shelves now accepts that book by itself and fills in the author.",
    "If it’s the wrong book, tap it in the row and choose “None of these”. Spines that were hard to read are still always checked with you.",
  ] },
  { size: "small", date: "2026-12-29", title: "No more stray code in suggestions", notes: [
    "Some suggested titles and authors showed bits of code, such as “Homer&nbsp;”. They now read as they should.",
  ] },
  { size: "small", date: "2026-12-29", title: "Covers on the right in the catalogue", notes: [
    "When you open a book in the catalogue, its cover is now to the right of the links, as it is in the bookshelf.",
  ] },
  { size: "small", date: "2026-12-29", title: "Fewer wrong book suggestions", notes: [
    "Shelves no longer suggests books that only share a few common words with the one on your shelf.",
    "It searches longer for the right title, and keeps volumes and years apart.",
  ] },
  { size: "small", date: "2026-12-29", title: "Search usage on the Costs page", notes: [
    "Whoever runs Shelves can see on the Costs page how many of the day's 1,000 Google Books searches are used, and how many were made in the last 30 days.",
  ] },
  { size: "new", date: "2026-12-29", title: "Books with several authors", notes: [
    "A book now keeps all of its authors, and you can add or remove them one by one.",
    "Arranged by author, the catalogue lists a book under each of them. It still counts as one book.",
    "When a spine names several authors, a match is found if any one of them agrees.",
  ] },
  { size: "new", date: "2026-12-29", title: "Google Books can identify a book too", notes: [
    "When Open Library doesn't have a book but its title and author agree with Google Books, Shelves now accepts it by itself.",
    "The summary and each matched book say which catalogue agreed.",
  ] },
  { size: "small", date: "2026-12-29", title: "You decide when to search again", notes: [
    "While you check a scan, changing a title or author no longer starts a search by itself. Tap Search again to look for the new title, or Use as typed to keep your own words and move on.",
    "A book you add by hand works the same way.",
  ] },
  { size: "small", date: "2026-12-29", title: "The row keeps its shape", notes: [
    "While you check a scan, the picture of the row at the top is no longer squashed if the row is tall.",
  ] },
  { size: "small", date: "2026-12-29", title: "Links to Open Library", notes: [
    "While you check a scan, each suggestion from Open Library now has a link to its page, as those from Google Books do.",
    "Open Library’s logo is beside what comes from it.",
  ] },
  { size: "small", date: "2026-12-29", title: "The turn button stays put", notes: [
    "While you check a book, the button that turns its picture is always at the right edge, however narrow the picture is.",
  ] },
  { size: "small", date: "2026-12-29", title: "Edit details on its own line", notes: [
    "When you open a book on its shelf, Edit details is now below the link to its record, not beside it.",
  ] },
  { size: "new", date: "2026-12-29", title: "Slanted books", notes: [
    "Books that lean now get an outline that follows their angle, so they are easier to tap.",
    "The close-up turns a leaning book so that its title is level.",
  ] },
  { size: "small", date: "2026-12-29", title: "See what was found before you start", notes: [
    "After a scan, Shelves first shows how many books it found, how many it identified, and how many need you. You can start checking at any time, or tap a book in the row to begin there.",
  ] },
  { size: "new", date: "2026-12-29", title: "Leave a book for later", notes: [
    "While you check a scan, tap Later to skip a book. It turns amber in the row.",
    "At the end, a list shows the books you left. Look at each again, or mark it unclear.",
    "The catalogue can show only the unclear books.",
  ] },
  { size: "new", date: "2026-12-29", title: "Keep books you can’t make out", notes: [
    "If a spine can’t be read while you check a scan, choose “I can’t make it out” under “Something wrong with this book?”. The book is saved in its place and marked unclear, even without a title.",
    "Search for “unclear” to find these books later, and use Edit details to correct them.",
  ] },
  { size: "small", date: "2026-12-29", title: "Pictures stay in view while you check a scan", notes: [
    "The row and the close-up of the book stay in place, and only the questions below them scroll. With your phone on its side, the whole page still scrolls.",
  ] },
  { size: "small", date: "2026-12-29", title: "Accepted books turn green", notes: [
    "While you check a scan, books that are already accepted are now green with a small tick in the row at the top, instead of dark.",
  ] },
  { size: "small", date: "2026-12-29", title: "Capitals from your phone’s keyboard", notes: [
    "When you type a title or an author on a phone, the keyboard starts each word with a capital. Tap shift for a small letter.",
  ] },
  { size: "small", date: "2026-12-29", title: "A magnifier for framing a row", notes: [
    "While you drag a brass dot, a round lens shows the corner under your thumb, enlarged.",
  ] },
  { size: "small", date: "2026-12-28", title: "Tidier Google suggestions", notes: [
    "While you check a scan, the suggestions now sit under the name of the catalogue they come from: Open Library or Google Books.",
    "Suggestions from Google Books now line up with the others, with the link inside each one, and more of them show a cover.",
  ] },
  { size: "new", date: "2026-12-28", title: "More books found", notes: [
    "When Open Library doesn’t seem to have a book you scanned, Shelves now looks in Google Books too. Its suggestions are listed below the others, and you choose.",
    "For this, the book’s title and author are sent to Google, but nothing about you or your library.",
  ] },
  { size: "new", date: "2026-12-28", title: "A quick tour", notes: [
    "New to Shelves? A short tour shows you how it works, in five pictures. It opens by itself the first time you sign in.",
    "See it again whenever you like: tap the question mark at the top.",
  ] },
  { size: "new", date: "2026-12-28", title: "This changelog", notes: [
    "See what has changed in Shelves, and which version you have. The link is at the bottom of the page.",
  ] },
  { size: "small", date: "2026-12-28", title: "A familiar Google button", notes: [
    "The sign-in screen now has the standard Google button that you know from other sites.",
  ] },
  { size: "new", date: "2026-12-28", title: "Book details in the catalogue", notes: [
    "Tap a book in the catalogue to see its details right there, without leaving the list.",
    "From there you can edit the book, or go to its place on the bookshelf.",
  ] },
  { size: "new", date: "2026-12-28", title: "What scans cost", notes: [
    "Reading a photo costs a little money. The person who runs Shelves can now see what each scan cost and who made it.",
  ] },
  { size: "small", date: "2026-12-28", title: "Saving works again", notes: [
    "Fixed a problem that stopped new rows and edits from being saved.",
  ] },
  { size: "new", date: "2026-12-28", title: "Sign in without Google", notes: [
    "No Google account? Sign in with a code sent to your email.",
  ] },
  { size: "new", date: "2026-12-28", title: "Public links", notes: [
    "Make a library public, and anyone with its link can look at the books without signing in. They never see your photos or email address.",
    "Replace the link or make the library private again whenever you like. The old link stops working at once.",
    "If you open someone’s public link, you can keep that library in your own Shelves.",
  ] },
  { size: "small", date: "2026-12-28", title: "A new address", notes: [
    "Shelves moved to shelves.tomvancura.com. The old address brings you here.",
  ] },
  { size: "new", date: "2026-12-28", title: "Look after a library together", notes: [
    "Let someone edit a library you share, so they can add, change and remove books too.",
    "Recent changes shows who changed what, and the owner can undo it.",
    "If two people change the same row, Shelves tells you instead of quietly replacing the other person’s work.",
  ] },
  { size: "big", date: "2026-12-28", title: "Share your libraries", notes: [
    "Share a library with people you choose, by email. You decide whether they see your photos, and you can stop sharing at any time.",
    "Libraries shared with you appear on the main screen, with their owner’s name.",
    "Search only your own books, or everyone’s at once.",
    "The person who runs Shelves can approve new people inside the app.",
  ] },
  { size: "new", date: "2026-12-28", title: "Undo", notes: [
    "Recent changes lists everything added, changed or removed in the last 30 days. Undo any of it with a tap.",
    "Libraries whose names differ only by an accent no longer get mixed up.",
  ] },
  { size: "small", date: "2026-12-28", title: "Turning pages", notes: [
    "The books you see while a photo is being read now turn their pages, as they were meant to.",
  ] },
  { size: "small", date: "2026-12-28", title: "Search stays in reach", notes: [
    "Search, the bookshelf buttons and the other controls stay at the top while you scroll.",
  ] },
  { size: "new", date: "2026-12-28", title: "Something to watch while you wait", notes: [
    "While a photo is being read, leather books open, turn their pages and settle on a shelf.",
  ] },
  { size: "new", date: "2026-12-28", title: "Light and dark", notes: [
    "Tap the sun or moon at the top to switch between light and dark.",
    "Tap the name Shelves to return to the main screen.",
  ] },
  { size: "new", date: "2026-12-27", title: "Easier checking after a scan", notes: [
    "Shelves now asks one simple question at a time about each book, and shows other choices only when you need them.",
    "Go back to any book you have already checked.",
  ] },
  { size: "new", date: "2026-12-27", title: "A tidier look", notes: [
    "Long titles now fit on the spines.",
    "Calmer stone, slimmer wood and a neater main screen and catalogue.",
  ] },
  { size: "small", date: "2026-12-27", title: "Rebuilt behind the scenes", notes: [
    "Shelves was rebuilt so that it is easier to improve. Everything looks and works as it did before.",
  ] },
  { size: "new", date: "2026-12-27", title: "Covers and years", notes: [
    "After a scan, Shelves looks up each book in Open Library, a free online catalogue, and adds its cover and the year it first came out.",
    "When it isn’t sure, it offers up to three suggestions to choose from.",
    "Categories now come from one tidy list, and the catalogue can be arranged by year.",
  ] },
  { size: "small", date: "2026-12-27", title: "A new name", notes: [
    "Shelf Finder is now called Shelves.",
  ] },
  { size: "big", date: "2026-12-27", title: "The first version", notes: [
    "Photograph a row of books, and Shelves reads the titles from the spines for you to check.",
    "See your books on drawn bookshelves or in the photos you took, and search to find where any book is.",
    "Sign in with Google. Your library is private to you.",
  ] },
];

// Gives each version its number. The list is newest first, as on the page.
export function numbered(releases: Release[]): (Release & { version: string })[] {
  let [big, added, small] = [0, 0, 0];
  return releases.toReversed().map(r => {
    if (r.size === "big") [big, added, small] = [big + 1, 0, 0];
    else if (r.size === "new") [added, small] = [added + 1, 0];
    else small++;
    return { ...r, version: `${big}.${added}.${small}` };
  }).reverse();
}
export const CHANGELOG = numbered(RELEASES);
export const VERSION = CHANGELOG[0]!.version;
