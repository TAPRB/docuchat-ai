import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Layers,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CHUNKING_CONFIG, type ParseProgress, type ProcessedDocument } from '../types/rag';
import { formatFileSize } from '../services/fileParser';
import { FileDropzone } from './FileDropzone';

interface DocumentSidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  document: ProcessedDocument | null;
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  onRemoveDocument: () => void;
  isProcessing: boolean;
  progress: ParseProgress | null;
  uploadError: string | null;
  hasEnvKey: boolean;
  sessionApiKey: string;
  onSessionApiKeyChange: (key: string) => void;
  suggestedQuestions: string[];
  onSuggestedQuestionClick: (question: string) => void;
  disabledChat: boolean;
  onInspectChunk: (chunkIndex: number) => void;
}

export const DocumentSidebar: React.FC<DocumentSidebarProps> = ({
  isOpen,
  onCloseMobile,
  document,
  onFileSelected,
  onLoadSample,
  onRemoveDocument,
  isProcessing,
  progress,
  uploadError,
  hasEnvKey,
  sessionApiKey,
  onSessionApiKeyChange,
  suggestedQuestions,
  onSuggestedQuestionClick,
  disabledChat,
  onInspectChunk,
}) => {
  const [showAllChunks, setShowAllChunks] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [revealKey, setRevealKey] = useState(false);

  const isKeyConfigured = hasEnvKey || sessionApiKey.trim().length > 0;
  const visibleChunks = document
    ? showAllChunks
      ? document.chunks
      : document.chunks.slice(0, 4)
    : [];

  return (
    <aside className={`sidebar ${isOpen ? 'is-open' : 'is-closed'}`} aria-label="Document Panel">
      <div className="sidebar-header">
        <span className="sidebar-title">Knowledge Source</span>
        <button
          type="button"
          className="icon-btn mobile-only"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
        >
          <X size={16} />
        </button>
      </div>

      <div className="sidebar-scroll">
        {/* Upload Area */}
        <FileDropzone
          onFileSelected={onFileSelected}
          isProcessing={isProcessing}
          progress={progress}
          error={uploadError}
          compact={Boolean(document)}
        />

        {!document && !isProcessing && (
          <button type="button" className="sample-btn" onClick={onLoadSample}>
            <Sparkles size={14} />
            <span>Try sample policy document</span>
          </button>
        )}

        {/* Active Document Card */}
        {document && (
          <section className="sidebar-card">
            <div className="doc-card-head">
              <div className="doc-file-badge" data-type={document.fileType}>
                <FileText size={16} />
              </div>
              <div className="doc-card-info">
                <div className="doc-card-name" title={document.name}>
                  {document.name}
                </div>
                <div className="doc-card-sub">
                  {document.isSample ? 'Sample TXT' : document.fileType.toUpperCase()} ·{' '}
                  {formatFileSize(document.fileSize)}
                </div>
              </div>
              <button
                type="button"
                className="icon-btn danger-hover"
                onClick={onRemoveDocument}
                title="Remove document"
                aria-label="Remove active document"
              >
                <Trash2 size={15} />
              </button>
            </div>

            <div className="stats-grid">
              <div className="stat-box">
                <span className="stat-value">{document.pageCount}</span>
                <span className="stat-label">{document.pageCount === 1 ? 'Page' : 'Pages'}</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{document.wordCount.toLocaleString()}</span>
                <span className="stat-label">Words</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{document.chunks.length}</span>
                <span className="stat-label">Chunks</span>
              </div>
            </div>

            <div className="pipeline-meta">
              <Layers size={12} aria-hidden="true" />
              <span>
                ~{CHUNKING_CONFIG.targetWords} words/chunk · {CHUNKING_CONFIG.overlapWords}-word
                overlap · Top {CHUNKING_CONFIG.topK}
              </span>
            </div>
          </section>
        )}

        {/* Suggested Questions */}
        {document && suggestedQuestions.length > 0 && (
          <section className="sidebar-section">
            <div className="section-label">
              <BookOpen size={13} />
              <span>Try asking</span>
            </div>
            <div className="suggestion-list">
              {suggestedQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="suggestion-chip"
                  disabled={disabledChat}
                  onClick={() => onSuggestedQuestionClick(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Indexed Chunks Browser */}
        {document && (
          <section className="sidebar-section">
            <div className="section-label-row">
              <span className="section-label">
                <Layers size={13} />
                <span>Document Chunks ({document.chunks.length})</span>
              </span>
            </div>
            <div className="chunk-mini-list">
              {visibleChunks.map((chunk) => (
                <button
                  key={chunk.id}
                  type="button"
                  className="chunk-mini-item"
                  onClick={() => onInspectChunk(chunk.index)}
                  title={`Click to view Chunk ${chunk.index}`}
                >
                  <div className="chunk-mini-head">
                    <span className="chunk-mini-id">Chunk {chunk.index}</span>
                    <span className="chunk-mini-meta">
                      {chunk.wordCount}w ·{' '}
                      {chunk.pageStart === chunk.pageEnd
                        ? `p.${chunk.pageStart}`
                        : `p.${chunk.pageStart}-${chunk.pageEnd}`}
                    </span>
                  </div>
                  <p className="chunk-mini-preview">
                    {chunk.text.slice(0, 95).replace(/\s+/g, ' ')}
                    {chunk.text.length > 95 ? '…' : ''}
                  </p>
                </button>
              ))}
            </div>
            {document.chunks.length > 4 && (
              <button
                type="button"
                className="text-toggle-btn"
                onClick={() => setShowAllChunks((v) => !v)}
              >
                {showAllChunks ? (
                  <>
                    <ChevronUp size={13} /> Show fewer chunks
                  </>
                ) : (
                  <>
                    <ChevronDown size={13} /> Show all {document.chunks.length} chunks
                  </>
                )}
              </button>
            )}
          </section>
        )}
      </div>

      {/* Footer API Key Status */}
      <div className="sidebar-footer">
        <div className="api-status-row">
          <div className={`api-status-dot ${isKeyConfigured ? 'is-ok' : 'is-missing'}`} />
          <span className="api-status-text">
            {hasEnvKey
              ? 'Gemini key loaded (.env)'
              : sessionApiKey.trim()
              ? 'Session key active (memory only)'
              : 'Gemini API key missing'}
          </span>
          {!hasEnvKey && (
            <button
              type="button"
              className="key-toggle-btn"
              onClick={() => setShowKeyInput((v) => !v)}
            >
              <KeyRound size={12} />
              <span>{showKeyInput ? 'Hide' : 'Set key'}</span>
            </button>
          )}
          {hasEnvKey && <CheckCircle2 size={14} className="ok-icon" />}
        </div>

        {!hasEnvKey && showKeyInput && (
          <div className="session-key-box">
            <div className="session-key-input-wrap">
              <input
                type={revealKey ? 'text' : 'password'}
                value={sessionApiKey}
                onChange={(e) => onSessionApiKeyChange(e.target.value)}
                placeholder="Paste VITE_GEMINI_API_KEY (session only)"
                className="session-key-input"
                autoComplete="off"
              />
              <button
                type="button"
                className="icon-btn tiny"
                onClick={() => setRevealKey((r) => !r)}
                aria-label={revealKey ? 'Hide key' : 'Show key'}
              >
                {revealKey ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
            <p className="session-key-hint">
              Stored in memory only (never saved to browser storage). For local dev, add{' '}
              <code>VITE_GEMINI_API_KEY</code> to <code>.env</code>.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};
