import { describe, expect, it } from 'vitest';
import {
  ANTI_HALLUCINATION_FALLBACK,
  buildContextPrompt,
  extractCitedChunks,
  isFallbackResponse,
} from '../gemini';
import type { RetrievalResult } from '../../types/rag';

describe('extractCitedChunks', () => {
  it('extracts single, grouped, and shorthand chunk citations sorted and deduplicated', () => {
    expect(extractCitedChunks('See [Chunk 1] and [Chunk 3] [Chunk 1].')).toEqual([1, 3]);
    expect(extractCitedChunks('Confirmed in [Chunk 1, Chunk 2].')).toEqual([1, 2]);
    expect(extractCitedChunks('Details in [Chunk 2, 3].')).toEqual([2, 3]);
    expect(extractCitedChunks('No citations here [2026].')).toEqual([]);
  });
});

describe('isFallbackResponse', () => {
  it('detects exact anti-hallucination fallback and refusal variants', () => {
    expect(isFallbackResponse(ANTI_HALLUCINATION_FALLBACK)).toBe(true);
    expect(
      isFallbackResponse('This detail is not found in the provided document.')
    ).toBe(true);
    expect(
      isFallbackResponse('Employees receive a $750 setup stipend [Chunk 1].')
    ).toBe(false);
  });
});

describe('buildContextPrompt', () => {
  it('wraps document name, chunk metadata, and user question cleanly', () => {
    const retrieval: RetrievalResult = {
      query: 'What is the laptop reporting window?',
      hasRelevantMatches: true,
      isBroadQuery: false,
      durationMs: 0.9,
      chunks: [
        {
          chunk: {
            id: 'chunk-2',
            index: 2,
            text: 'Notify the SOC within 2 hours.',
            wordCount: 6,
            startWord: 451,
            endWord: 456,
            pageStart: 2,
            pageEnd: 3,
          },
          score: 88,
          rawScore: 2.1,
          bm25Score: 1.4,
          cosineScore: 0.25,
          matchedTerms: ['laptop', 'report'],
          rank: 1,
        },
      ],
    };

    const prompt = buildContextPrompt('policy.pdf', retrieval.query, retrieval);
    expect(prompt).toContain('<document_name>policy.pdf</document_name>');
    expect(prompt).toContain('[Chunk 2] (Pages 2–3 | Words 451–456 | Relevance: 88%)');
    expect(prompt).toContain('Notify the SOC within 2 hours.');
    expect(prompt).toContain('<user_question>What is the laptop reporting window?</user_question>');
  });
});
