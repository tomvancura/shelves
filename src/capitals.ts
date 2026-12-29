// Capitals for titles and authors, put in as someone types. Only the word being typed ever changes, and only its first
// letter: words that were already there, and capitals someone took out again, stay as they are.
export type Name = "title" | "author";

// Words that stay as typed, unless they come first.
const SMALL: Record<Name, string[]> = {
  title: "a an and as at but by for from in into nor of on or per the to via vs with de des du et la le und von".split(" "),
  author: "af al and av da de del della den der des di dos du el et ibn la le ten ter und van von zu".split(" "),
};
const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu, IN_WORD = /[\p{L}\p{M}\p{N}'’]/u;

const isSmall = (word: string, first: boolean, name: Name) => !first && SMALL[name].includes(word);
// Too early to tell: "o" may become "of", and "i" may become "iPhone".
const early = (word: string, first: boolean, name: Name) => [...word].length === 1 || (!first && SMALL[name].some(s => s.startsWith(word)));
// The first word, or the first of a subtitle.
const isFirst = (before: string, name: Name) => !/[\p{L}\p{N}]/u.test(name === "title" ? before.replace(/^.*[:?!]\s/su, "") : before);

function capital(word: string): string {
  const [letter] = word, upper = letter.toUpperCase(), rest = word.slice(letter.length);
  return upper.length === letter.length && !/\p{Lu}/u.test(rest) ? upper + rest : word; // "iPhone" and "ß" stay
}

/* The text after typing something that ends at the cursor. It is always as long as before, so the cursor can stay put. */
export function capitals(was: string, text: string, cursor: number, name: Name): string {
  const typed = text.slice(0, cursor), after = text.slice(cursor);
  const old = was.endsWith(after) ? was.slice(0, was.length - after.length) : was;
  let from = 0;
  while (from < typed.length && typed[from] === old[from]) from++;
  if (from === typed.length) return text; // something was deleted
  const joined = IN_WORD.test(after[0] ?? ""); // typing right up against a word that was there
  return typed.replace(WORD, (word, start: number) => {
    const end = start + word.length, first = isFirst(typed.slice(0, start), name), begun = typed.slice(start, Math.min(from, end));
    if (end < from || (end === typed.length && joined)) return word;
    // A word that was there already is left alone, unless it was too early to tell, or a space now parts it from the next.
    if (begun && !early(begun, first, name) && !(joined && end === from)) return word;
    const wait = end === typed.length ? early(word, first, name) : isSmall(word, first, name);
    return wait ? word : capital(word);
  }) + after;
}

/* The text once typing is over, when a last word such as the "b" of "Plan b" has nothing more to wait for. */
export function finished(was: string, text: string, name: Name): string {
  const end = text.trimEnd(), last = [...end.matchAll(WORD)].at(-1);
  if (!last || last.index + last[0].length < end.length) return text;
  const [word] = last, first = isFirst(end.slice(0, last.index), name);
  const before = [...was.matchAll(WORD)].at(-1)?.[0];
  if (before?.toLowerCase() === word.toLowerCase() || !early(word, first, name) || isSmall(word, first, name)) return text;
  return text.slice(0, last.index) + capital(word) + text.slice(end.length);
}
