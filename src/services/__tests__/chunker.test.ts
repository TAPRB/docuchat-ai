import { describe, expect, it } from 'vitest';
import { chunkPages } from '../chunker';
import { SAMPLE_DOCUMENT_CONTENT } from '../../data/sampleDocument';

function makeWords(count: number, prefix = 'word'): string {
  return Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`).join(' ');
}

describe('chunkPages', () => {
  it('returns an empty array when given empty pages', () => {
    expect(chunkPages([])).toEqual([]);
    expect(chunkPages([{ pageNumber: 1, text: '   \n\n  ', wordCount: 0 }])).toEqual([]);
  });

  it('keeps a short document in a single chunk with exact word metadata', () => {
    const text = 'Hello world this is a concise sample document.';
    const chunks = chunkPages([{ pageNumber: 1, text, wordCount: 8 }], 500, 50);

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      id: 'chunk-1',
      index: 1,
      wordCount: 8,
      startWord: 1,
      endWord: 8,
      pageStart: 1,
      pageEnd: 1,
    });
  });

  it('creates exact 50-word overlapping chunks across the sample policy', () => {
    const totalWords = SAMPLE_DOCUMENT_CONTENT.trim().split(/\s+/).length;
    const chunks = chunkPages(
      [{ pageNumber: 1, text: SAMPLE_DOCUMENT_CONTENT.trim(), wordCount: totalWords }],
      500,
      50
    );

    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks[0].startWord).toBe(1);
    expect(chunks[0].endWord).toBe(500);
    expect(chunks[chunks.length - 1].endWord).toBe(totalWords);

    for (let i = 1; i < chunks.length; i++) {
      const overlap = chunks[i - 1].endWord - chunks[i].startWord + 1;
      expect(overlap).toBe(50);
    }
  });

  it('tracks pageStart and pageEnd accurately across multi-page documents', () => {
    const pages = [
      { pageNumber: 1, text: makeWords(300, 'p1w'), wordCount: 300 },
      { pageNumber: 2, text: makeWords(350, 'p2w'), wordCount: 350 },
      { pageNumber: 3, text: makeWords(400, 'p3w'), wordCount: 400 },
    ];

    const chunks = chunkPages(pages, 500, 50);

    expect(chunks).toHaveLength(3);
    expect(chunks[0].pageStart).toBe(1);
    expect(chunks[0].pageEnd).toBe(2);
    expect(chunks[1].pageStart).toBe(2);
    expect(chunks[1].pageEnd).toBe(3);
    expect(chunks[2].pageStart).toBe(3);
    expect(chunks[2].pageEnd).toBe(3);
  });

  it('absorbs a tiny trailing remainder into the previous chunk', () => {
    const text = makeWords(530);
    const chunks = chunkPages([{ pageNumber: 1, text, wordCount: 530 }], 500, 50);

    expect(chunks).toHaveLength(1);
    expect(chunks[0].startWord).toBe(1);
    expect(chunks[0].endWord).toBe(530);
    expect(chunks[0].wordCount).toBe(530);
  });
});
