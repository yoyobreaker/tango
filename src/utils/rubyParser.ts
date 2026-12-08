export type RubySegment =
  | { type: 'text'; text: string }
  | { type: 'ruby'; base: string; rt: string };

const RUBY_TAG_RE = /<ruby\b[^>]*>([\s\S]*?)<\/ruby>/gi;

function sanitizePlainFragment(raw: string): string {
  return raw.replace(/<[^>]*>/g, '');
}

/**
 * Parses `<ruby>base<rt>reading</rt></ruby>` markup into structured segments
 * without executing or preserving arbitrary HTML tags.
 */
export function parseRubySegments(input: string): RubySegment[] {
  if (!input) return [];

  const segments: RubySegment[] = [];
  let lastIndex = 0;
  RUBY_TAG_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = RUBY_TAG_RE.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const plain = sanitizePlainFragment(input.slice(lastIndex, match.index));
      if (plain) {
        segments.push({ type: 'text', text: plain });
      }
    }

    const inner = match[1];
    const rtMatch = inner.match(/<rt\b[^>]*>([\s\S]*?)<\/rt>/i);
    if (rtMatch) {
      const baseRaw = inner.replace(/<rt\b[^>]*>[\s\S]*?<\/rt>/gi, '').replace(/<rp\b[^>]*>[\s\S]*?<\/rp>/gi, '');
      const base = sanitizePlainFragment(baseRaw).trim();
      const rt = sanitizePlainFragment(rtMatch[1]).trim();
      if (base && rt) {
        segments.push({ type: 'ruby', base, rt });
      } else if (base) {
        segments.push({ type: 'text', text: base });
      }
    } else {
      const plainInner = sanitizePlainFragment(inner);
      if (plainInner) {
        segments.push({ type: 'text', text: plainInner });
      }
    }

    lastIndex = RUBY_TAG_RE.lastIndex;
  }

  if (lastIndex < input.length) {
    const tail = sanitizePlainFragment(input.slice(lastIndex));
    if (tail) {
      segments.push({ type: 'text', text: tail });
    }
  }

  return segments;
}

/**
 * Strips `<ruby>` / `<rt>` / `<rp>` and any stray HTML tags, returning plain Japanese text
 * suitable for TTS speech synthesis and plain-text comparisons.
 */
export function stripRubyMarkup(input: string): string {
  if (!input) return '';
  return parseRubySegments(input)
    .map((seg) => (seg.type === 'ruby' ? seg.base : seg.text))
    .join('');
}

export function splitParagraphs(text: string): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}
