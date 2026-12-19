import { describe, expect, it } from 'vitest';
import { chunkPages } from '../chunker';
import { buildSearchIndex, retrieveTopChunks, stemToken } from '../retriever';
import { SAMPLE_DOCUMENT_CONTENT } from '../../data/sampleDocument';

function buildSampleIndex() {
  const words = SAMPLE_DOCUMENT_CONTENT.trim().split(/\s+/).length;
  const chunks = chunkPages(
    [{ pageNumber: 1, text: SAMPLE_DOCUMENT_CONTENT.trim(), wordCount: words }],
    500,
    50
  );
  return buildSearchIndex(chunks);
}

describe('stemToken', () => {
  it('normalizes common English inflections', () => {
    expect(stemToken('refunds')).toBe('refund');
    expect(stemToken('policies')).toBe('policy');
    expect(stemToken('applying')).toBe('apply');
    expect(stemToken('submitted')).toBe('submit');
  });
});

describe('retrieveTopChunks', () => {
  const index = buildSampleIndex();

  it('handles empty queries and empty indexes gracefully', () => {
    expect(retrieveTopChunks(index, '   ', 3).hasRelevantMatches).toBe(false);
    expect(retrieveTopChunks(buildSearchIndex([]), 'stipend', 3).chunks).toEqual([]);
  });

  it('ranks the most relevant chunk first for policy questions', () => {
    const stipendRes = retrieveTopChunks(
      index,
      'What is the one-time home office stipend and what items are excluded?',
      3
    );
    expect(stipendRes.hasRelevantMatches).toBe(true);
    expect(stipendRes.chunks[0].chunk.index).toBe(1);
    expect(stipendRes.chunks[0].matchedTerms).toContain('stipend');

    const laptopRes = retrieveTopChunks(
      index,
      'How long do I have to report a lost corporate laptop?',
      3
    );
    expect(laptopRes.hasRelevantMatches).toBe(true);
    expect(laptopRes.chunks[0].chunk.index).toBe(2);
    expect(laptopRes.chunks[0].matchedTerms).toContain('laptop');

    const parentalRes = retrieveTopChunks(
      index,
      'How many weeks of paid parental leave does NovaBank provide?',
      3
    );
    expect(parentalRes.hasRelevantMatches).toBe(true);
    expect(parentalRes.chunks[0].chunk.index).toBe(2);
    expect(parentalRes.chunks[0].matchedTerms).toContain('parental');
  });

  it('never returns more than topK chunks', () => {
    const res = retrieveTopChunks(index, 'NovaBank remote work policy', 2);
    expect(res.chunks.length).toBeLessThanOrEqual(2);
    expect(res.chunks[0].rank).toBe(1);
    expect(res.chunks[1].rank).toBe(2);
  });

  it('flags completely off-topic queries as having no relevant matches', () => {
    const res = retrieveTopChunks(index, 'Who won the 2022 FIFA World Cup?', 3);
    expect(res.hasRelevantMatches).toBe(false);
    expect(res.chunks[0].score).toBe(0);
    expect(res.chunks[0].matchedTerms).toEqual([]);
  });

  it('detects broad summary queries even without specific keywords', () => {
    const res = retrieveTopChunks(index, 'Summarize this document', 3);
    expect(res.isBroadQuery).toBe(true);
    expect(res.hasRelevantMatches).toBe(true);
    expect(res.chunks.length).toBeGreaterThan(0);
  });
});
