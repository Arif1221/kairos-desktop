// Words in a song that a pet acts out.

export type Trick = "jump" | "spin" | "wiggle" | "wave" | "nod" | "love";

const CUES: [Trick, RegExp][] = [
  ["love", /^(love[drs]?|lovin|loving|lover|heart|hearts|kiss|kissed|darling|baby|pyaar|pyar|ishq|dil|amor|corazon)$/],
  ["spin", /^(spin|spinning|round|around|turn|turning|circles?)$/],
  ["jump", /^(jump|jumping|fly|flying|up|high|higher|sky)$/],
  ["wiggle", /^(dance|dancing|dancin|move|shake|party|naach|nach)$/],
  ["wave", /^(hey|hello|hi|bye|goodbye)$/],
];

/** What a pet does when this word is sung, if anything. */
export function cueFor(word: string): Trick | undefined {
  const w = word.toLowerCase().replace(/[^\p{L}]/gu, "");
  return CUES.find(([, words]) => words.test(w))?.[0];
}
