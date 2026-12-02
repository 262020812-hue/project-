export interface TextHighlightSegment {
  text: string;
  kind: 'plain' | 'excerpt' | 'search' | 'search-active';
  matchIndex?: number;
}

/**
 * Splits a page of document text into typed highlight segments for:
 * 1) Cited verbatim evidence excerpts (`excerpt`)
 * 2) In-document search matches (`search` / `search-active`)
 * Case-insensitive substring matching without regex-injection risk.
 */
export function buildHighlightedSegments(params: {
  pageText: string;
  searchQuery?: string;
  activeExcerpt?: string;
  activeMatchIndex?: number;
}): {
  segments: TextHighlightSegment[];
  searchMatchCount: number;
  excerptMatched: boolean;
} {
  const { pageText, searchQuery = '', activeExcerpt = '', activeMatchIndex = 0 } = params;
  if (!pageText) {
    return { segments: [], searchMatchCount: 0, excerptMatched: false };
  }

  const normalizedQuery = searchQuery.trim();
  const normalizedExcerpt = activeExcerpt.trim();

  // Track highlighted ranges [start, end, kind, matchIndex?]
  interface Span {
    start: number;
    end: number;
    kind: 'excerpt' | 'search' | 'search-active';
    matchIndex?: number;
  }

  const spans: Span[] = [];
  const lowerPage = pageText.toLowerCase();

  let excerptMatched = false;
  if (normalizedExcerpt.length >= 6) {
    const snippetProbe = normalizedExcerpt.slice(0, 120).toLowerCase();
    const idx = lowerPage.indexOf(snippetProbe);
    if (idx !== -1) {
      excerptMatched = true;
      spans.push({
        start: idx,
        end: Math.min(pageText.length, idx + normalizedExcerpt.length),
        kind: 'excerpt',
      });
    } else {
      // Fallback: match the first 36 characters of the excerpt if whitespace differs slightly
      const shortProbe = normalizedExcerpt.slice(0, 36).toLowerCase();
      const shortIdx = shortProbe.length >= 8 ? lowerPage.indexOf(shortProbe) : -1;
      if (shortIdx !== -1) {
        excerptMatched = true;
        spans.push({
          start: shortIdx,
          end: Math.min(pageText.length, shortIdx + Math.min(normalizedExcerpt.length, 160)),
          kind: 'excerpt',
        });
      }
    }
  }

  let searchMatchCount = 0;
  if (normalizedQuery.length >= 1) {
    const qLower = normalizedQuery.toLowerCase();
    let cursor = 0;
    while (cursor < lowerPage.length) {
      const foundIdx = lowerPage.indexOf(qLower, cursor);
      if (foundIdx === -1) break;
      const isCurrent = searchMatchCount === activeMatchIndex;
      spans.push({
        start: foundIdx,
        end: foundIdx + normalizedQuery.length,
        kind: isCurrent ? 'search-active' : 'search',
        matchIndex: searchMatchCount,
      });
      searchMatchCount += 1;
      cursor = foundIdx + Math.max(1, normalizedQuery.length);
    }
  }

  if (spans.length === 0) {
    return {
      segments: [{ text: pageText, kind: 'plain' }],
      searchMatchCount: 0,
      excerptMatched,
    };
  }

  // Sort spans by start index; search matches take visual priority over excerpt overlap
  const sorted = [...spans].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    const priority = (k: Span['kind']) =>
      k === 'search-active' ? 3 : k === 'search' ? 2 : 1;
    return priority(b.kind) - priority(a.kind);
  });

  // Resolve overlaps cleanly using non-overlapping segments
  const resolved: Span[] = [];
  for (const span of sorted) {
    const last = resolved[resolved.length - 1];
    if (!last || span.start >= last.end) {
      resolved.push({ ...span });
    } else if (span.kind !== 'excerpt' && last.kind === 'excerpt') {
      // Split the excerpt around the higher-priority search hit
      const origEnd = last.end;
      if (span.start > last.start) {
        last.end = span.start;
        resolved.push({ ...span });
      } else {
        resolved[resolved.length - 1] = { ...span };
      }
      if (span.end < origEnd) {
        resolved.push({ start: span.end, end: origEnd, kind: 'excerpt' });
      }
    } else if (span.end > last.end) {
      resolved.push({
        start: last.end,
        end: span.end,
        kind: span.kind,
        matchIndex: span.matchIndex,
      });
    }
  }

  const segments: TextHighlightSegment[] = [];
  let pos = 0;
  for (const s of resolved) {
    if (s.start > pos) {
      segments.push({ text: pageText.slice(pos, s.start), kind: 'plain' });
    }
    if (s.end > s.start) {
      segments.push({
        text: pageText.slice(s.start, s.end),
        kind: s.kind,
        matchIndex: s.matchIndex,
      });
    }
    pos = Math.max(pos, s.end);
  }
  if (pos < pageText.length) {
    segments.push({ text: pageText.slice(pos), kind: 'plain' });
  }

  return { segments, searchMatchCount, excerptMatched };
}

/**
 * Counts search matches across all pages of a TenderFile so the viewer can jump across pages.
 */
export function findPagesWithMatches(
  pages: Array<{ page: number; text: string }>,
  query: string
): Array<{ page: number; count: number }> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: Array<{ page: number; count: number }> = [];
  for (const p of pages) {
    const lower = (p.text || '').toLowerCase();
    let count = 0;
    let cursor = 0;
    while (cursor < lower.length) {
      const idx = lower.indexOf(q, cursor);
      if (idx === -1) break;
      count += 1;
      cursor = idx + Math.max(1, q.length);
    }
    if (count > 0) {
      results.push({ page: p.page, count });
    }
  }
  return results;
}
