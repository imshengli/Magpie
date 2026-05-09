// Parsers + sanitizers for LLM responses. Defensive on purpose:
// LLM output is best-effort, never trust shape, always fall back.

const MAX_TAG_LENGTH = 40;
const MAX_TAGS = 8;

/**
 * Extract tags from a raw assistant reply. Tolerates:
 * - bare JSON: `["a", "b"]`
 * - fenced JSON: ` ```json\n[...]\n``` `
 * - leading prose then array
 * Throws on un-parseable input so the caller can fall back.
 */
export function parseTagsResponse(raw: string): string[] {
  const json = extractJsonArrayString(raw);
  if (!json) throw new Error('no JSON array found in response');

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    throw new Error(`invalid JSON: ${(err as Error).message}`);
  }
  if (!Array.isArray(parsed)) throw new Error('parsed value is not an array');

  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of parsed) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > MAX_TAG_LENGTH) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= MAX_TAGS) break;
  }
  if (out.length === 0) throw new Error('no usable tag strings in array');
  return out;
}

/**
 * Find the first balanced top-level JSON array substring. Naïve bracket
 * counting that ignores brackets inside strings — good enough for our
 * tightly-shaped tag responses.
 */
function extractJsonArrayString(raw: string): string | null {
  const start = raw.indexOf('[');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (escape) { escape = false; continue; }
    if (ch === '\\') { escape = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return raw.slice(start, i + 1);
    }
  }
  return null;
}
