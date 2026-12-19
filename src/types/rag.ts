export type DocumentFileType = 'pdf' | 'txt';

export interface ParsedPage {
  pageNumber: number;
  text: string;
  wordCount: number;
}

export interface DocumentChunk {
  /** Stable identifier, e.g. "chunk-1" */
  id: string;
  /** 1-based display index used in inline citations like [Chunk 1] */
  index: number;
  /** Raw text content of the chunk */
  text: string;
  /** Total word count of this chunk */
  wordCount: number;
  /** 1-based starting word offset in the full document */
  startWord: number;
  /** 1-based ending word offset in the full document */
  endWord: number;
  /** Starting PDF page number (1 for TXT files) */
  pageStart: number;
  /** Ending PDF page number (1 for TXT files) */
  pageEnd: number;
}

export interface ProcessedDocument {
  id: string;
  name: string;
  fileType: DocumentFileType;
  fileSize: number;
  pageCount: number;
  wordCount: number;
  chunks: DocumentChunk[];
  processedAt: number;
  isSample?: boolean;
}

export interface RetrievedChunk {
  chunk: DocumentChunk;
  /** Normalized relevance score from 0 to 100 */
  score: number;
  /** Raw hybrid score before normalization */
  rawScore: number;
  /** BM25 lexical score component */
  bm25Score: number;
  /** TF-IDF cosine similarity component (0..1) */
  cosineScore: number;
  /** Unique query tokens matched in this chunk (for highlighting) */
  matchedTerms: string[];
  /** Rank position (1 = highest relevance) */
  rank: number;
}

export interface RetrievalResult {
  query: string;
  chunks: RetrievedChunk[];
  /** False when no query terms meaningfully matched any chunk */
  hasRelevantMatches: boolean;
  /** True when the question looks like a broad summary/overview query */
  isBroadQuery: boolean;
  /** Duration of client-side retrieval in milliseconds */
  durationMs: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  /** For assistant messages: exact retrieval result sent to the LLM */
  retrieval?: RetrievalResult;
  /** Exact user prompt sent alongside the retrieved context */
  promptPreview?: string;
  /** True while tokens are streaming in from Gemini */
  isStreaming?: boolean;
  /** True when anti-hallucination fallback was triggered */
  isFallback?: boolean;
  /** Error message if generation failed */
  error?: string;
  /** Model identifier used to answer */
  model?: string;
  /** Total response latency in ms */
  latencyMs?: number;
  /** Chunk indices explicitly cited inside the answer */
  citedChunks?: number[];
}

export interface ParseProgress {
  percent: number;
  status: string;
}

export const CHUNKING_CONFIG = {
  targetWords: 500,
  overlapWords: 50,
  topK: 3,
} as const;
