/**
 * Static ReDoS safety check for Keeper-entered `blocked_terms` regular expressions (`SEC-04`).
 * Rejects nested quantifiers, quantified alternations, backreferences, lookarounds with quantifiers, and patterns > 100 chars.
 */

export const MAX_REGEX_LEN = 100;

type GroupFrame = { hasRepeat: boolean; hasAlt: boolean; isLookaround: boolean };

function readQuantifier(pattern: string, pos: number): { repeating: boolean; nextPos: number } | null {
  const ch = pattern[pos];
  if (ch === '*' || ch === '+') {
    const nextPos = pattern[pos + 1] === '?' ? pos + 2 : pos + 1;
    return { repeating: true, nextPos };
  }
  if (ch === '?') {
    const nextPos = pattern[pos + 1] === '?' ? pos + 2 : pos + 1;
    return { repeating: false, nextPos };
  }
  if (ch === '{') {
    const m = /^\{(\d+)(?:,(\d*))?\}/.exec(pattern.slice(pos));
    if (!m) return null;
    const min = Number(m[1]);
    const max = m[2] === undefined ? min : m[2] === '' ? Infinity : Number(m[2]);
    const after = pos + m[0].length;
    const nextPos = pattern[after] === '?' ? after + 1 : after;
    return { repeating: max > 1, nextPos };
  }
  return null;
}

/** Return null when `pattern` is safe to compile and execute, or an error message if rejected. */
export function validateSafeRegex(pattern: string): string | null {
  if (!pattern || pattern.length > MAX_REGEX_LEN) {
    return `Regex must be 1 to ${MAX_REGEX_LEN} characters`;
  }
  try {
    new RegExp(pattern, 'iu');
  } catch {
    return 'Invalid regular expression';
  }

  const stack: GroupFrame[] = [];
  let inClass = false;
  let lastWasQuant = false;
  let i = 0;

  while (i < pattern.length) {
    const ch = pattern[i]!;

    if (ch === '\\') {
      if (!inClass) {
        const next = pattern[i + 1] ?? '';
        if (/[1-9]/.test(next) || (next === 'k' && pattern[i + 2] === '<')) {
          return 'Backreferences are not allowed in blocked-term regexes';
        }
        lastWasQuant = false;
      }
      i += 2;
      continue;
    }

    if (inClass) {
      if (ch === ']') {
        inClass = false;
        lastWasQuant = false;
      }
      i++;
      continue;
    }

    if (ch === '[') {
      inClass = true;
      lastWasQuant = false;
      i++;
      continue;
    }

    if (ch === '(') {
      let isLookaround = false;
      let jump = 1;
      if (pattern[i + 1] === '?') {
        if (pattern.startsWith('(?<=', i) || pattern.startsWith('(?<!', i)) {
          isLookaround = true;
          jump = 4;
        } else if (pattern.startsWith('(?=', i) || pattern.startsWith('(?!', i)) {
          isLookaround = true;
          jump = 3;
        } else if (pattern.startsWith('(?:', i)) {
          jump = 3;
        }
      }
      stack.push({ hasRepeat: false, hasAlt: false, isLookaround });
      lastWasQuant = false;
      i += jump;
      continue;
    }

    if (ch === '|') {
      const top = stack[stack.length - 1];
      if (top) top.hasAlt = true;
      lastWasQuant = false;
      i++;
      continue;
    }

    if (ch === ')') {
      const closed = stack.pop();
      if (!closed) return 'Invalid regular expression';
      const q = readQuantifier(pattern, i + 1);
      if (q?.repeating) {
        if (stack.some((g) => g.isLookaround)) {
          return 'Quantifiers inside lookarounds are not allowed';
        }
        if (closed.hasRepeat) return 'Nested quantifiers are not allowed';
        if (closed.hasAlt) return 'Quantified alternations are not allowed';
      }
      const parent = stack[stack.length - 1];
      if (parent && !closed.isLookaround && (closed.hasRepeat || Boolean(q?.repeating))) {
        parent.hasRepeat = true;
      }
      if (q) {
        lastWasQuant = true;
        i = q.nextPos;
      } else {
        lastWasQuant = false;
        i++;
      }
      continue;
    }

    const q = readQuantifier(pattern, i);
    if (q) {
      if (lastWasQuant) return 'Nested quantifiers are not allowed';
      if (q.repeating) {
        if (stack.some((g) => g.isLookaround)) {
          return 'Quantifiers inside lookarounds are not allowed';
        }
        const top = stack[stack.length - 1];
        if (top) top.hasRepeat = true;
      }
      lastWasQuant = true;
      i = q.nextPos;
      continue;
    }

    lastWasQuant = false;
    i++;
  }

  return null;
}
