import { CHUNKING_CONFIG, type DocumentChunk, type ParsedPage } from '../types/rag';

interface WordWithPage {
  word: string;
  pageNumber: number;
  /** True if a paragraph break preceded this word */
  paragraphStart: boolean;
}

/**
 * Splits parsed pages into a flat word stream while retaining
 * page numbers and paragraph breaks for readable chunk rendering.
 */
function buildWordStream(pages: ParsedPage[]): WordWithPage[] {
  const stream: WordWithPage[] = [];

  for (const page of pages) {
    const paragraphs = page.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
      const words = paragraphs[pIdx]
        .replace(/\n/g, ' ')
        .split(/\s+/)
        .filter(Boolean);

      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        stream.push({
          word: words[wIdx],
          pageNumber: page.pageNumber,
          paragraphStart: wIdx === 0 && stream.length > 0,
        });
      }
    }
  }

  return stream;
}

function reconstructText(slice: WordWithPage[]): string {
  let out = '';
  for (let i = 0; i < slice.length; i++) {
    const token = slice[i];
    if (i === 0) {
      out += token.word;
    } else if (token.paragraphStart) {
      out += `\n\n${token.word}`;
    } else {
      out += ` ${token.word}`;
    }
  }
  return out;
}

/**
 * Splits extracted document pages into overlapping chunks.
 * Default: ~500 words per chunk with a 50-word overlap (step size: 450 words).
 */
export function chunkPages(
  pages: ParsedPage[],
  targetWords: number = CHUNKING_CONFIG.targetWords,
  overlapWords: number = CHUNKING_CONFIG.overlapWords
): DocumentChunk[] {
  const safeTarget = Math.max(50, Math.floor(targetWords));
  const safeOverlap = Math.max(0, Math.min(Math.floor(overlapWords), safeTarget - 10));
  const step = safeTarget - safeOverlap;

  const stream = buildWordStream(pages);
  if (stream.length === 0) return [];

  const chunks: DocumentChunk[] = [];
  let start = 0;
  let chunkIndex = 1;

  while (start < stream.length) {
    let end = Math.min(start + safeTarget, stream.length);

    // If the trailing remainder would be tiny (< 60 words), absorb it into the previous chunk
    // unless this is the only chunk.
    const remaining = stream.length - end;
    if (remaining > 0 && remaining < Math.min(60, Math.floor(safeTarget * 0.15))) {
      end = stream.length;
    }

    const slice = stream.slice(start, end);
    const pageStart = slice[0].pageNumber;
    const pageEnd = slice[slice.length - 1].pageNumber;

    chunks.push({
      id: `chunk-${chunkIndex}`,
      index: chunkIndex,
      text: reconstructText(slice),
      wordCount: slice.length,
      startWord: start + 1,
      endWord: end,
      pageStart,
      pageEnd,
    });

    if (end >= stream.length) break;
    start += step;
    chunkIndex++;
  }

  return chunks;
}
