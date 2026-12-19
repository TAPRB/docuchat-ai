import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Code2,
  FileText,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import type { DocumentChunk, RetrievalResult } from '../types/rag';

interface ContextDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  retrieval: RetrievalResult | null;
  promptPreview?: string;
  highlightedChunkIndex: number | null;
  /** Optional direct inspection of a single document chunk from the sidebar */
  inspectedChunk: DocumentChunk | null;
  onClearInspectedChunk: () => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(text: string, terms: string[]): React.ReactNode {
  const uniqueTerms = Array.from(
    new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2))
  ).sort((a, b) => b.length - a.length);

  if (uniqueTerms.length === 0) return text;

  const pattern = new RegExp(`(${uniqueTerms.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  const lowerSet = new Set(uniqueTerms.map((t) => t.toLowerCase()));

  return parts.map((part, i) =>
    lowerSet.has(part.toLowerCase()) ? (
      <mark key={i} className="term-highlight">
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export const ContextDrawer: React.FC<ContextDrawerProps> = ({
  isOpen,
  onClose,
  retrieval,
  promptPreview,
  highlightedChunkIndex,
  inspectedChunk,
  onClearInspectedChunk,
}) => {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [showPrompt, setShowPrompt] = useState(false);
  const chunkRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // Auto-expand and scroll to cited chunk when user clicks an inline [Chunk N] chip
  useEffect(() => {
    if (!isOpen || highlightedChunkIndex === null) return;
    const target = chunkRefs.current.get(highlightedChunkIndex);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const matching = retrieval?.chunks.find((c) => c.chunk.index === highlightedChunkIndex);
    if (matching) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(matching.chunk.id);
        return next;
      });
    }
  }, [isOpen, highlightedChunkIndex, retrieval]);

  const toggleExpand = (chunkId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(chunkId)) next.delete(chunkId);
      else next.add(chunkId);
      return next;
    });
  };

  return (
    <aside
      className={`context-drawer ${isOpen ? 'is-open' : 'is-closed'}`}
      aria-label="Retrieved Context Drawer"
    >
      <div className="drawer-header">
        <div className="drawer-title-group">
          <Layers size={16} className="accent-icon" />
          <h2 className="drawer-title">
            {inspectedChunk ? `Chunk ${inspectedChunk.index} Preview` : 'Retrieved Context'}
          </h2>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Close Retrieved Context drawer"
        >
          <X size={16} />
        </button>
      </div>

      <div className="drawer-scroll">
        {inspectedChunk ? (
          <div className="drawer-body">
            {retrieval && (
              <button
                type="button"
                className="back-to-retrieval-btn"
                onClick={onClearInspectedChunk}
              >
                ← Back to retrieved chunks for last question
              </button>
            )}

            <div className="context-card is-highlighted">
              <div className="context-card-header">
                <span className="chunk-badge">
                  <FileText size={11} />
                  Chunk {inspectedChunk.index}
                </span>
                <span className="context-meta">
                  {inspectedChunk.pageStart === inspectedChunk.pageEnd
                    ? `Page ${inspectedChunk.pageStart}`
                    : `Pages ${inspectedChunk.pageStart}–${inspectedChunk.pageEnd}`}{' '}
                  · {inspectedChunk.wordCount} words
                </span>
              </div>
              <div className="context-range">
                Words {inspectedChunk.startWord}–{inspectedChunk.endWord}
              </div>
              <div className="context-text is-expanded">{inspectedChunk.text}</div>
            </div>
          </div>
        ) : !retrieval ? (
          <div className="drawer-empty">
            <div className="drawer-empty-icon">
              <Sparkles size={20} />
            </div>
            <h3>No context retrieved yet</h3>
            <p>
              Ask a question about your uploaded document. This drawer will display the exact top 3
              chunks sent to Gemini along with relevance scores and matched keywords.
            </p>
          </div>
        ) : (
          <div className="drawer-body">
            <div className="drawer-query-card">
              <div className="drawer-query-label">Active Query</div>
              <div className="drawer-query-text">“{retrieval.query}”</div>
              <div className="drawer-query-meta">
                <span>
                  Top {retrieval.chunks.length} {retrieval.chunks.length === 1 ? 'chunk' : 'chunks'}{' '}
                  sent to LLM
                </span>
                <span>{retrieval.durationMs} ms</span>
              </div>
            </div>

            {!retrieval.hasRelevantMatches && (
              <div className="inline-alert is-warning">
                Low lexical match detected — the answer may not appear in this document.
              </div>
            )}

            <div className="context-card-list">
              {retrieval.chunks.map((item) => {
                const { chunk, score, bm25Score, cosineScore, matchedTerms, rank } = item;
                const isHighlighted = highlightedChunkIndex === chunk.index;
                const isExpanded = expandedIds.has(chunk.id) || chunk.text.length < 480;

                return (
                  <div
                    key={chunk.id}
                    ref={(el) => {
                      if (el) chunkRefs.current.set(chunk.index, el);
                      else chunkRefs.current.delete(chunk.index);
                    }}
                    className={`context-card ${isHighlighted ? 'is-highlighted' : ''}`}
                  >
                    <div className="context-card-header">
                      <div className="context-card-badges">
                        <span className="chunk-badge">
                          <FileText size={11} />
                          Chunk {chunk.index}
                        </span>
                        <span className="rank-badge">#{rank}</span>
                      </div>
                      <span className="score-label">{score}% match</span>
                    </div>

                    <div className="score-bar-track" aria-hidden="true">
                      <div
                        className="score-bar-fill"
                        style={{ width: `${Math.max(score, 2)}%` }}
                      />
                    </div>

                    <div className="context-meta-row">
                      <span>
                        {chunk.pageStart === chunk.pageEnd
                          ? `Page ${chunk.pageStart}`
                          : `Pages ${chunk.pageStart}–${chunk.pageEnd}`}{' '}
                        · Words {chunk.startWord}–{chunk.endWord}
                      </span>
                      <span className="metric-mono" title="BM25 and TF-IDF cosine scores">
                        BM25 {bm25Score.toFixed(2)} · cos {cosineScore.toFixed(2)}
                      </span>
                    </div>

                    {matchedTerms.length > 0 && (
                      <div className="matched-terms-row">
                        {matchedTerms.slice(0, 6).map((term) => (
                          <span key={term} className="matched-term-chip">
                            {term}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className={`context-text ${isExpanded ? 'is-expanded' : ''}`}>
                      {renderHighlightedText(chunk.text, matchedTerms)}
                    </div>

                    {chunk.text.length >= 480 && (
                      <button
                        type="button"
                        className="text-toggle-btn"
                        onClick={() => toggleExpand(chunk.id)}
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp size={13} /> Collapse text
                          </>
                        ) : (
                          <>
                            <ChevronDown size={13} /> Read full chunk ({chunk.wordCount} words)
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {promptPreview && (
              <div className="prompt-inspector">
                <button
                  type="button"
                  className="prompt-toggle-btn"
                  onClick={() => setShowPrompt((v) => !v)}
                >
                  <span className="prompt-toggle-left">
                    <Code2 size={14} />
                    <span>View exact prompt sent to Gemini</span>
                  </span>
                  {showPrompt ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {showPrompt && (
                  <pre className="prompt-preview-pre">
                    <code>{promptPreview}</code>
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
