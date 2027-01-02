// Several authors in one text. Catalogues' authors are joined with commas, but a spine may say "Lee & Ray (eds.)" or "Lee, Ann".
type By = { author?: string };

const ROLES = "eds?|editors?|trans|translators?|illus|illustrators?";
const NOTES = new RegExp(String.raw`[([]\s*(?:${ROLES})\b[^)\]]*[)\]]|\bet\.? al(?:\.|\b)|\band others\b`, "giu");
const ROLE = new RegExp(String.raw`^(?:${ROLES})\.?$`, "u"); // not "Ed", which is a name
const ENDING = /^(?:jr|sr|ph\.?d|m\.?d|i{2,3}|iv)\.?$/iu;
const SURNAME = /^(?:(?:da|de|del|della|den|der|di|do|dos|du|el|la|le|ten|ter|van|von)\s+)*\S+$/iu;
const GIVEN = /^(?:\S+)(?:\s+\p{L}\.?)*$|^(?:\p{L}\.?[\s-]*)+$/u; // "Ursula K.", "J. R. R."
const lastFirst = (parts: string[]) => parts.length === 2 && SURNAME.test(parts[0]) && GIVEN.test(parts[1]);

// The names between two commas. "Jr." belongs to the name before it, and "ed." to none.
function named(text: string) {
  const parts: string[] = [];
  for (const s of text.split(",")) {
    const part = s.trim().replace(/\s+/g, " ").replace(/^\S+$|(?<=\S)\s\S+$/u, w => ROLE.test(w.trim()) ? "" : w);
    if (ENDING.test(part) && parts.length) parts[parts.length - 1] += `, ${part}`;
    else if (/[\p{L}\p{N}]/u.test(part)) parts.push(part);
  }
  return parts;
}
// "Lee, Ann" is one person. So is each half of "Lee, Ann & Ray, Joe", but "Lee, Ray & Fox" are three.
function people(text: string) {
  const groups = text.split(/\s*[&/+]\s*|\s+and\s+/iu).map(named).filter(g => g.length);
  const last = groups.at(-1), list = groups.length > 1 && last!.length === 1 && !last![0].includes(" ");
  return groups.flatMap(g => !list && lastFirst(g) ? [g.join(", ")] : g);
}
// Each person once. Open Library may list both "Ralph Johnson" and "Johnson, Ralph".
const person = (name: string) => String((name.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [name]).sort());
const once = (names: string[]) => names.filter((n, i) => names.findIndex(m => person(m) === person(n)) === i);

export const authorsOf = ({ author = "" }: By) => once(author.replace(NOTES, " ").split(";").flatMap(people));

// Puts names into one text that authorsOf splits again in the same places. Where commas would be misread, as after "Plato", it takes semicolons.
export function joinAuthors(names: string[]) {
  const all = once(names.map(n => n.trim()).filter(Boolean)), text = all.join(", ");
  return String(authorsOf({ author: text })) === String(once(all.flatMap(author => authorsOf({ author })))) ? text : all.join("; ");
}

// A long list cut short, for where there is little room.
export function byline({ author }: By) {
  const names = authorsOf({ author });
  return names.length > 3 ? `${joinAuthors(names.slice(0, 2))} and ${names.length - 2} others` : author;
}

// How a name is filed: the family name first. What comes before it is part of it with a capital, as in Le Guin, but not in de Beauvoir.
const BEFORE = /^(?:da|de|del|della|den|der|di|do|dos|du|el|la|le|ten|ter|van|von)$/iu;
function nameParts(name: string) {
  const [whole, ...rest] = name.split(/,\s*/), ends = rest.filter(r => ENDING.test(r)), words = whole.split(" ");
  // Already the other way round, one word, or not a person: "Museum of Modern Art".
  if (rest.length > ends.length || words.length < 2 || words.some(w => /^(?:of|the|for)$/iu.test(w))) return { given: "", before: "", family: name };
  let at = words.length - 1;
  while (at > 1 && BEFORE.test(words[at - 1])) at--;
  if (at === 1 && BEFORE.test(words[0])) at = 0; // Le Corbusier
  const small = words.slice(at, -1).filter(w => w === w.toLowerCase());
  return { given: [words.slice(0, at).join(" "), ...ends].filter(Boolean).join(", "), before: small.join(" "), family: words.slice(at).filter((w, i, all) => i === all.length - 1 || !small.includes(w)).join(" ") };
}
export function filedName(name: string) {
  const { given, before, family } = nameParts(name);
  return [family, [given, before].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}
// Only the family name, for where a line has to be short.
export function familyName(name: string) {
  const { given, before, family } = nameParts(name);
  return given || before ? [before, family].filter(Boolean).join(" ") : family.split(",")[0];
}
