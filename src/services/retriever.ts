import {
  CHUNKING_CONFIG,
  type DocumentChunk,
  type RetrievalResult,
  type RetrievedChunk,
} from '../types/rag';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'done', 'during', 'each',
  'for', 'from', 'further', 'had', 'has', 'have', 'having', 'he', 'her',
  'here', 'hers', 'herself', 'him', 'himself', 'his', 'how', 'i', 'if',
  'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'let', 'may', 'me',
  'might', 'more', 'most', 'must', 'my', 'myself', 'no', 'nor', 'not',
  'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours',
  'out', 'over', 'own', 'same', 'shall', 'she', 'should', 'so', 'some',
  'such', 'than', 'that', 'the', 'their', 'theirs', 'them', 'themselves',
  'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too',
  'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when',
  'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would',
  'you', 'your', 'yours', 'yourself', 'tell', 'give', 'explain', 'please',
  'about', 'according', 'document', 'file', 'pdf', 'text', 'based', 'mention',
  'mentioned', 'say', 'says', 'said', 'list', 'find', 'know', 'many', 'much',
]);

const BROAD_QUERY_PATTERNS = [
  /\bsummariz(e|e?s|ed|ing|ation)\b/i,
  /\bsummary\b/i,
  /\boverview\b/i,
  /\btl;?\s?dr\b/i,
  /\bmain (points|topics|takeaways|ideas)\b/i,
  /\bkey (points|takeaways|highlights|terms|findings)\b/i,
  /\bwhat is this (document|file|pdf|text|paper|policy|resume|cv) about\b/i,
  /\bwhat does this (document|file|pdf|text) cover\b/i,
];

/**
 * Lightweight English suffix stemmer so inflected forms match cleanly
 * (e.g., "refunds" -> "refund", "applying" -> "apply", "policies" -> "policy").
 */
export function stemToken(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  if (word.endsWith('ing') && word.length > 5) {
    const base = word.slice(0, -3);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      return base.slice(0, -1);
    }
    return base;
  }
  if (word.endsWith('ed') && word.length > 4) {
    const base = word.slice(0, -2);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      return base.slice(0, -1);
    }
    return base;
  }
  if (word.endsWith('ment') && word.length > 6) return word.slice(0, -4);
  if (word.endsWith('tion') && word.length > 6) return word.slice(0, -3) + 'e';
  if (word.endsWith('es') && word.length > 4 && /(s|sh|ch|x|z)es$/.test(word)) {
    return word.slice(0, -2);
  }
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) {
    return word.slice(0, -1);
  }
  return word;
}

export function tokenizeRaw(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g) ?? []).map((t) =>
    t.replace(/^'+|'+$/g, '')
  );
}

export function tokenizeForIndex(text: string): {
  stems: string[];
  rawTerms: string[];
  bigrams: string[];
} {
  const raw = tokenizeRaw(text);
  const rawTerms: string[] = [];
  const stems: string[] = [];

  for (const token of raw) {
    if (token.length < 2 && !/^\d+$/.test(token)) continue;
    if (STOPWORDS.has(token)) continue;
    rawTerms.push(token);
    stems.push(stemToken(token));
  }

  const bigrams: string[] = [];
  for (let i = 0; i < stems.length - 1; i++) {
    bigrams.push(`${stems[i]} ${stems[i + 1]}`);
  }

  return { stems, rawTerms, bigrams };
}

interface IndexedChunk {
  chunk: DocumentChunk;
  length: number;
  termFreqs: Map<string, number>;
  bigramSet: Set<string>;
  tfidfNorm: number;
  rawLowerText: string;
}

export interface SearchIndex {
  chunks: IndexedChunk[];
  docFreq: Map<string, number>;
  idf: Map<string, number>;
  avgDocLength: number;
  totalDocs: number;
}

/**
 * Builds an in-memory BM25 + TF-IDF index over document chunks.
 * Runs instantaneously client-side with zero external calls.
 */
export function buildSearchIndex(chunks: DocumentChunk[]): SearchIndex {
  const docFreq = new Map<string, number>();
  const rawIndexed: Array<{
    chunk: DocumentChunk;
    length: number;
    termFreqs: Map<string, number>;
    bigramSet: Set<string>;
  }> = [];

  let totalLength = 0;

  for (const chunk of chunks) {
    const { stems, bigrams } = tokenizeForIndex(chunk.text);
    const termFreqs = new Map<string, number>();

    for (const stem of stems) {
      termFreqs.set(stem, (termFreqs.get(stem) ?? 0) + 1);
    }

    for (const term of termFreqs.keys()) {
      docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }

    totalLength += stems.length;
    rawIndexed.push({
      chunk,
      length: stems.length,
      termFreqs,
      bigramSet: new Set(bigrams),
    });
  }

  const totalDocs = chunks.length;
  const avgDocLength = totalDocs > 0 ? totalLength / totalDocs : 1;

  // Smooth IDF (Lucene/BM25+ variant) so small documents still get positive weights
  const idf = new Map<string, number>();
  for (const [term, df] of docFreq.entries()) {
    const weight = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
    idf.set(term, Math.max(weight, 0.1));
  }

  const indexedChunks: IndexedChunk[] = rawIndexed.map((entry) => {
    let sumSq = 0;
    for (const [term, tf] of entry.termFreqs.entries()) {
      const w = (1 + Math.log(tf)) * (idf.get(term) ?? 0.1);
      sumSq += w * w;
    }
    return {
      ...entry,
      tfidfNorm: Math.sqrt(sumSq) || 1,
      rawLowerText: entry.chunk.text.toLowerCase(),
    };
  });

  return {
    chunks: indexedChunks,
    docFreq,
    idf,
    avgDocLength: Math.max(avgDocLength, 1),
    totalDocs,
  };
}

/**
 * Retrieves the top-K most relevant chunks using a hybrid score:
 * BM25 lexical relevance + TF-IDF cosine similarity + exact bigram phrase bonus.
 */
export function retrieveTopChunks(
  index: SearchIndex,
  query: string,
  topK: number = CHUNKING_CONFIG.topK
): RetrievalResult {
  const startTime = performance.now();
  const trimmedQuery = query.trim();
  const isBroadQuery = BROAD_QUERY_PATTERNS.some((re) => re.test(trimmedQuery));

  if (!trimmedQuery || index.chunks.length === 0) {
    return {
      query: trimmedQuery,
      chunks: [],
      hasRelevantMatches: false,
      isBroadQuery,
      durationMs: performance.now() - startTime,
    };
  }

  const { stems: queryStems, rawTerms: queryRawTerms, bigrams: queryBigrams } =
    tokenizeForIndex(trimmedQuery);

  // Deduplicate query terms while preserving pairing with raw token
  const uniqueQueryStems = Array.from(new Set(queryStems));
  const stemToRaw = new Map<string, string>();
  for (let i = 0; i < queryStems.length; i++) {
    if (!stemToRaw.has(queryStems[i])) {
      stemToRaw.set(queryStems[i], queryRawTerms[i]);
    }
  }

  // Fallback for broad overview queries or stopword-only queries
  if (uniqueQueryStems.length === 0 && isBroadQuery) {
    const selected = index.chunks.slice(0, topK).map((entry, i) => ({
      chunk: entry.chunk,
      score: 100 - i * 8,
      rawScore: 1,
      bm25Score: 0,
      cosineScore: 0,
      matchedTerms: [],
      rank: i + 1,
    }));
    return {
      query: trimmedQuery,
      chunks: selected,
      hasRelevantMatches: true,
      isBroadQuery: true,
      durationMs: performance.now() - startTime,
    };
  }

  // Precompute query TF-IDF vector norm
  const queryTf = new Map<string, number>();
  for (const s of queryStems) {
    queryTf.set(s, (queryTf.get(s) ?? 0) + 1);
  }
  let qNormSq = 0;
  for (const [term, tf] of queryTf.entries()) {
    const w = (1 + Math.log(tf)) * (index.idf.get(term) ?? 1.0);
    qNormSq += w * w;
  }
  const qNorm = Math.sqrt(qNormSq) || 1;

  // BM25 hyperparameters
  const k1 = 1.5;
  const b = 0.75;

  const scored = index.chunks.map((entry) => {
    let bm25 = 0;
    let dotProduct = 0;
    const matchedTerms: string[] = [];

    for (const term of uniqueQueryStems) {
      const tf = entry.termFreqs.get(term) ?? 0;
      if (tf === 0) continue;

      const idfVal = index.idf.get(term) ?? 0.5;
      const denom = tf + k1 * (1 - b + b * (entry.length / index.avgDocLength));
      bm25 += idfVal * ((tf * (k1 + 1)) / denom);

      const dWeight = (1 + Math.log(tf)) * idfVal;
      const qWeight = (1 + Math.log(queryTf.get(term) ?? 1)) * idfVal;
      dotProduct += dWeight * qWeight;

      const raw = stemToRaw.get(term);
      if (raw) matchedTerms.push(raw);
    }

    const cosine = dotProduct / (entry.tfidfNorm * qNorm);

    // Phrase / bigram overlap bonus
    let bigramMatches = 0;
    for (const bg of queryBigrams) {
      if (entry.bigramSet.has(bg)) bigramMatches++;
    }

    // Coverage bonus: proportion of unique query terms matched in this chunk
    const coverage =
      uniqueQueryStems.length > 0 ? matchedTerms.length / uniqueQueryStems.length : 0;

    // Exact query substring bonus (for multi-word phrases, acronyms, numbers)
    const phraseBonus =
      trimmedQuery.length >= 4 && entry.rawLowerText.includes(trimmedQuery.toLowerCase())
        ? 0.45
        : 0;

    const rawScore =
      bm25 * 0.55 + cosine * 3.2 + bigramMatches * 0.55 + coverage * 0.8 + phraseBonus;

    return {
      chunk: entry.chunk,
      rawScore,
      bm25Score: bm25,
      cosineScore: cosine,
      matchedTerms,
    };
  });

  scored.sort((a, b) => {
    if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
    return a.chunk.index - b.chunk.index;
  });

  const maxRaw = scored[0]?.rawScore ?? 0;
  const hasRelevantMatches = maxRaw > 0.08 || isBroadQuery;

  // For broad summary queries with sparse term overlap, sample representative chunks
  // (beginning, middle, end) so the summary covers the full document.
  let topEntries = scored.slice(0, topK);
  if (isBroadQuery && maxRaw < 0.25 && index.chunks.length > topK) {
    const indices = [
      0,
      Math.floor((index.chunks.length - 1) / 2),
      index.chunks.length - 1,
    ];
    const uniqueIndices = Array.from(new Set(indices)).slice(0, topK);
    topEntries = uniqueIndices.map((idx) => {
      const entry = index.chunks[idx];
      return {
        chunk: entry.chunk,
        rawScore: 1,
        bm25Score: 0,
        cosineScore: 0,
        matchedTerms: [],
      };
    });
  }

  // Theoretical ceiling normalization so genuinely weak matches show realistic low % scores
  // rather than misleadingly claiming "100% match".
  const theoreticalScale = Math.max(maxRaw, uniqueQueryStems.length * 0.9, 1.0);

  const chunks: RetrievedChunk[] = topEntries.map((item, i) => {
    let pct = 0;
    if (item.rawScore > 0) {
      const relative = maxRaw > 0 ? item.rawScore / maxRaw : 0;
      const absolute = Math.min(item.rawScore / theoreticalScale, 1);
      pct = Math.round((relative * 0.55 + absolute * 0.45) * 100);
      pct = Math.max(1, Math.min(99, pct));
    }
    return {
      chunk: item.chunk,
      score: pct,
      rawScore: Number(item.rawScore.toFixed(3)),
      bm25Score: Number(item.bm25Score.toFixed(3)),
      cosineScore: Number(item.cosineScore.toFixed(3)),
      matchedTerms: item.matchedTerms,
      rank: i + 1,
    };
  });

  return {
    query: trimmedQuery,
    chunks,
    hasRelevantMatches,
    isBroadQuery,
    durationMs: Number((performance.now() - startTime).toFixed(2)),
  };
}
