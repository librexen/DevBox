export interface RegexMatch {
  text: string;
  index: number;
  groups: (string | undefined)[];
}

export interface RegexResult {
  matches: RegexMatch[];
  truncated: boolean;
}

export type RegexResponse = { value: RegexResult; error?: never } | { error: string; value?: never };

export function testRegex(pattern: string, flags: string, text: string): RegexResult {
  const regex = new RegExp(pattern, flags.includes("g") ? flags : flags + "g");
  const matches: RegexMatch[] = [];
  // Lookaheads can capture the same large string at each position.
  let remaining = 2 * 1024 * 1024;
  for (const match of text.matchAll(regex)) {
    for (const part of match) remaining -= (part?.length ?? 0) + 1;
    if (matches.length === 1000 || remaining < 0) return { matches, truncated: true };
    matches.push({ text: match[0], index: match.index, groups: match.slice(1) });
  }
  return { matches, truncated: false };
}
