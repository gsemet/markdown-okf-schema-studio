/**
 * What the words of a diagram sent to the PlantUML JAR can stand for, for the second reading of the
 * file-read check (`plantUmlStrictReads.ts`). The check does not run the preprocessor: it keeps every
 * value a word can have where it is used, and gives up on a value it cannot know.
 *
 * This module must not import `vscode`.
 */
import { wordCharacters } from "./plantUmlCommands";
import { type PlantUmlCharacters } from "./plantUmlLetters";

/** A value of a word; null when the check cannot know it, false when the word has none and stands for itself. */
export type WordValue = string | null | false;

/**
 * How sure it is that a definition is made before what follows: always, perhaps, or at a moment that
 * is not known (the body of a procedure or of a loop).
 */
export type Certainty = "certain" | "maybe" | "deferred";

const MAX_VALUES = 8;
/** The most definitions examined again one inside the other. */
const MAX_AGAIN = 3;
/** The most definitions examined again in one diagram. */
const MAX_EXAMINED = 5000;
/** The most starts of built names that are told apart. */
const MAX_RESERVED = 32;
const MAX_TEXTS = 64;
const MAX_TEXT_LENGTH = 4096;
const MAX_DRAWN_LENGTH = 65_536;

/** A word of a text: where it starts and what it is. */
interface Occurrence {
  from: number;
  word: string;
}

const union = (first: ReadonlySet<WordValue>, second: Iterable<WordValue>): Set<WordValue> => {
  const all = new Set([...first, ...second]);
  return all.size > MAX_VALUES ? new Set([null]) : all;
};

const same = (first: ReadonlySet<WordValue> | undefined, second: ReadonlySet<WordValue>): boolean =>
  first !== undefined && first.size === second.size && [...second].every((value) => first.has(value));

export class PlantUmlWords {
  /** Names of functions and procedures: a text that calls one is computed. */
  readonly functions = new Set<string>();
  /** Changes with every change of a value, so that a file is read again. */
  version = 0;
  private readonly current = new Map<string, Set<WordValue>>();
  private readonly sometimes = new Map<string, Set<WordValue>>();
  private readonly ever = new Map<string, Set<WordValue>>();
  private lost = false;
  /** The definitions made at any moment, each with the values it gives with the words known by then. */
  private readonly again = new Map<string, Map<string, () => readonly WordValue[]>>();
  /** The words whose definitions are being examined again. */
  private readonly examined = new Set<string>();
  private examinations = 0;
  /** The values found for these words, as long as `madeAt` has not changed. */
  private readonly made = new Map<string, WordValue[]>();
  private madeAt = "";
  private definitions = 0;
  /** A definition made at any moment could not be followed. */
  private unfollowed = false;
  /** How the names the diagram builds start: a text that holds one of them is not known. */
  private readonly reserved: string[] = [];
  /** The words of a text: PlantUML looks up a whole one, never a part. */
  private readonly runs: RegExp;
  private readonly oneRun: RegExp;

  constructor(characters: PlantUmlCharacters) {
    this.runs = new RegExp(`\\$?[${wordCharacters(characters)}]+`, "gu");
    this.oneRun = new RegExp(`^\\$?[${wordCharacters(characters)}]+$`, "u");
  }

  /** Whether the name is one word; PlantUML also takes a name with other characters. */
  isWord(name: string): boolean {
    return this.oneRun.test(name);
  }

  /** Whether the word may be defined already. */
  isDefined(word: string): boolean {
    return this.current.has(word) || this.ever.has(word) || this.mayBeBuilt(word);
  }

  /** Whether a name the diagram builds can stand in the text. */
  private mayBeBuilt(text: string): boolean {
    return this.lost || this.reserved.some((start) => text.includes(start));
  }

  /** Notes that a variable whose name starts with `start` may be set; undefined: a variable of any name. */
  reserve(start: string | undefined): void {
    if (!start || this.reserved.length >= MAX_RESERVED) {
      this.version += this.lost ? 0 : 1;
      this.lost = true;
    } else if (!this.mayBeBuilt(start)) {
      this.reserved.push(start);
      this.version += 1;
    }
  }

  define(word: string, values: Iterable<WordValue>, certainty: Certainty): void {
    const made = union(new Set(), values);
    this.ever.set(word, union(this.ever.get(word) ?? new Set(), made));
    const map = certainty === "deferred" ? this.sometimes : this.current;
    const before = map.get(word);
    let after = made;
    if (certainty === "maybe") {
      after = union(before ?? new Set([false]), made);
    } else if (certainty === "deferred") {
      after = union(before ?? new Set(), made);
    }
    if (!same(before, after)) {
      map.set(word, after);
      this.version += 1;
    }
  }

  /**
   * Notes that `word` is defined at any moment as `text`: the words of the text may get other values
   * before that, so `values` is asked again each time the word is used.
   */
  defineAgain(word: string, text: string, params: ReadonlySet<string>, values: () => readonly WordValue[]): void {
    const known = this.again.get(word) ?? new Map<string, () => readonly WordValue[]>();
    this.again.set(word, known);
    const key = `${text}\0${[...params].join(",")}`;
    if (known.has(key) || known.size > MAX_VALUES) {
      return;
    }
    this.definitions += 1;
    known.set(key, known.size < MAX_VALUES ? values : () => [null]);
  }

  /** The values of the definitions made at any moment; null when they cannot be followed. */
  private valuesAgain(word: string): WordValue[] {
    const known = this.again.get(word);
    if (!known) {
      return [];
    }
    const moment = `${String(this.version)} ${String(this.definitions)} ${String(this.functions.size)}`;
    if (moment !== this.madeAt) {
      this.made.clear();
      this.madeAt = moment;
    }
    let values = this.made.get(word);
    if (!values) {
      this.examinations += known.size;
      if (this.examined.has(word) || this.examined.size >= MAX_AGAIN || this.examinations > MAX_EXAMINED) {
        this.unfollowed = true;
        return [null];
      }
      const before = this.unfollowed;
      this.unfollowed = known.size > MAX_VALUES;
      this.examined.add(word);
      values = [...known].flatMap(([key, valuesNow]) => key.startsWith(`${word}\0`) ? [] : valuesNow());
      this.examined.delete(word);
      // What was cut short is not the answer for another use.
      if (!this.unfollowed) {
        this.made.set(word, values);
      }
      this.unfollowed ||= before;
    }
    return values;
  }

  undefine(word: string, certainty: Certainty): void {
    if (certainty === "certain") {
      this.version += this.current.delete(word) ? 1 : 0;
    } else if (this.current.has(word)) {
      this.define(word, [false], "maybe");
    }
  }

  /** The values of a word where it is used; `later`: at any moment after its definitions. */
  valuesOf(word: string, later: boolean): Set<WordValue> {
    return this.mayBeBuilt(word) ? new Set([null]) : this.writtenValuesOf(word, later);
  }

  /** The values the diagram writes for the word, whatever a built name sets. */
  private writtenValuesOf(word: string, later: boolean): Set<WordValue> {
    const values = union(this.current.get(word) ?? new Set<WordValue>([false]), [...this.sometimes.get(word) ?? [], ...this.valuesAgain(word)]);
    return later ? union(values, [false, ...(this.ever.get(word) ?? [])]) : values;
  }

  private knows(word: string, params: ReadonlySet<string>): boolean {
    return params.has(word) || this.current.has(word) || this.ever.has(word) || this.functions.has(word);
  }

  /** The words of the text that are defined, parameters or functions; `any`: every word when any can be. */
  private occurrences(text: string, params: ReadonlySet<string>, any: boolean): Occurrence[] {
    const found: Occurrence[] = [];
    const read = (run: string, from: number): void => {
      if ((any && this.lost) || this.knows(run, params)) {
        found.push({ from, word: run });
        return;
      }
      if (run.startsWith("$")) {
        read(run.slice(1), from + 1);
      } else if (run.startsWith("n") && text[from - 1] === "\\" && this.knows(run.slice(1), params)) {
        found.push({ from: from + 1, word: run.slice(1) });
      }
    };
    for (const match of text.matchAll(this.runs)) {
      read(match[0], match.index);
    }
    return found;
  }

  /** Whether the text holds a word that is defined, a parameter or a function. */
  holds(text: string, params: ReadonlySet<string>): boolean {
    return this.reserved.some((start) => text.includes(start)) || this.occurrences(text, params, true).length > 0;
  }

  /**
   * Every text `text` can become when its words are replaced; "computed" when one of them is not
   * known, "unchecked" when there are too many to check.
   */
  replace(text: string, params: ReadonlySet<string>, later: boolean): string[] | "computed" | "unchecked" {
    if (this.reserved.some((start) => text.includes(start))) {
      return "computed";
    }
    const found = this.occurrences(text, params, true);
    if (found.length === 0) {
      return [text];
    }
    let choices: Choice[] = [new Map()];
    for (const { from, word } of found) {
      if (this.functions.has(word) && text[from + word.length] === "(") {
        return "computed";
      }
      if (choices[0]?.has(word)) {
        continue;
      }
      const values = params.has(word) ? new Set([null]) : this.valuesOf(word, later);
      if (values.has(null)) {
        return "computed";
      }
      if (values.size === 1) {
        // Set in place, to stay linear.
        for (const choice of choices) {
          choice.set(word, [...values][0] as string | false);
        }
        continue;
      }
      if (choices.length * values.size > MAX_TEXTS) {
        return "unchecked";
      }
      choices = choices.flatMap((choice) => [...values].map((value) => new Map(choice).set(word, value as string | false)));
    }
    if (choices.every(changesNothing)) {
      return [text];
    }
    const texts = choices.map((choice) => replaced(text, found, choice, MAX_TEXT_LENGTH));
    return texts.some((made) => made === undefined) ? "computed" : texts as string[];
  }

  /**
   * The texts a drawn line can become, a word that is not known left as written: a built name
   * that may change a word takes none of its written values away. `complete` is false
   * when there are too many or when one is too long; `everyValue`: each value is in one of the texts at least.
   */
  drawn(text: string, params: ReadonlySet<string>, later: boolean): { texts: string[]; complete: boolean; everyValue: boolean } {
    const found = this.occurrences(text, params, false);
    if (found.length === 0) {
      return { texts: [text], complete: true, everyValue: true };
    }
    const known = new Map<string, Array<string | false>>();
    this.unfollowed = false;
    let size = 1;
    let rows = 1;
    for (const { word } of found) {
      if (known.has(word)) {
        continue;
      }
      const all = params.has(word) ? [false as const] : [...this.writtenValuesOf(word, later)];
      const values = [...new Set(all.map((value) => value ?? false))];
      known.set(word, values);
      size = Math.min(size * values.length, MAX_TEXTS + 1);
      rows = Math.max(rows, values.length);
    }
    let choices: Choice[] = [new Map()];
    const complete = size <= MAX_TEXTS;
    if (!complete) {
      choices = Array.from({ length: rows }, (_, row) =>
        new Map([...known].map(([word, values]) => [word, values[row % values.length] as string | false])));
    } else {
      for (const [word, values] of known) {
        if (values.length === 1) {
          choices.forEach((choice) => choice.set(word, values[0] as string | false));
        } else {
          choices = choices.flatMap((choice) => values.map((value) => new Map(choice).set(word, value)));
        }
      }
    }
    const followed = !this.unfollowed;
    if (choices.every(changesNothing)) {
      return { texts: [text], complete: followed, everyValue: followed };
    }
    const texts = choices.map((choice) => replaced(text, found, choice, MAX_DRAWN_LENGTH));
    const short = texts.filter((made) => made !== undefined);
    const everyValue = followed && short.length === texts.length;
    return { texts: [...new Set(short)], complete: complete && everyValue, everyValue };
  }
}

/** What each word of a text stands for; false leaves it as written. */
type Choice = Map<string, string | false>;

const changesNothing = (choice: Choice): boolean => [...choice.values()].every((value) => value === false);

/** The text with each word replaced: a `##` next to a replaced word goes with it. */
function replaced(text: string, found: readonly Occurrence[], choice: Choice, limit: number): string | undefined {
  let output = "";
  let from = 0;
  let joins = false;
  for (const occurrence of found) {
    const value = choice.get(occurrence.word);
    if (value === undefined || value === false) {
      continue;
    }
    const between = text.slice(from, occurrence.from);
    output += joins && between.startsWith("##") ? between.slice(2) : between;
    output = output.endsWith("##") ? output.slice(0, -2) : output;
    output += value;
    if (output.length > limit) {
      return undefined;
    }
    from = occurrence.from + occurrence.word.length;
    joins = true;
  }
  const rest = text.slice(from);
  const all = output + (joins && rest.startsWith("##") ? rest.slice(2) : rest);
  return all.length > limit ? undefined : all;
}
