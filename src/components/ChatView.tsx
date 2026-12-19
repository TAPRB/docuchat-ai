import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  FileSearch,
  FileUp,
  ShieldCheck,
  Sparkles,
  Square,
} from 'lucide-react';
import type { ChatMessage, ParseProgress, ProcessedDocument } from '../types/rag';
import { FileDropzone } from './FileDropzone';
import { MessageBubble } from './MessageBubble';

interface ChatViewProps {
  document: ProcessedDocument | null;
  messages: ChatMessage[];
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: (question?: string) => void;
  onStopStreaming: () => void;
  isGenerating: boolean;
  isApiKeyMissing: boolean;
  selectedMessageId: string | null;
  activeChunkIndex: number | null;
  onCitationClick: (messageId: string, chunkIndex: number) => void;
  onInspectContext: (messageId: string) => void;
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  isProcessingFile: boolean;
  parseProgress: ParseProgress | null;
  uploadError: string | null;
  starterQuestions: string[];
}

export const ChatView: React.FC<ChatViewProps> = ({
  document,
  messages,
  inputValue,
  onInputChange,
  onSend,
  onStopStreaming,
  isGenerating,
  isApiKeyMissing,
  selectedMessageId,
  activeChunkIndex,
  onCitationClick,
  onInspectContext,
  onFileSelected,
  onLoadSample,
  isProcessingFile,
  parseProgress,
  uploadError,
  starterQuestions,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!scrollRef.current) return;
    if (messages.length === 0) {
      scrollRef.current.scrollTop = 0;
    } else {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isGenerating, document]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (inputValue.trim() && document && !isGenerating) {
        onSend();
      }
    }
  };

  const canSend = Boolean(document && inputValue.trim() && !isGenerating);

  return (
    <main className="chat-main">
      {isApiKeyMissing && (
        <div className="env-banner" role="status">
          <AlertTriangle size={15} className="env-banner-icon" />
          <span>
            <strong>Gemini API key not configured.</strong> Create a <code>.env</code> file in
            the project root with <code>VITE_GEMINI_API_KEY=your_key</code> and restart Vite (or
            click <strong>Set key</strong> in the sidebar for session-only testing).
          </span>
        </div>
      )}

      <div className="chat-scroll" ref={scrollRef}>
        {!document ? (
          <div className="welcome-wrap">
            <div className="welcome-hero">
              <div className="welcome-badge">
                <Sparkles size={13} />
                <span>Client-Side Retrieval-Augmented Generation</span>
              </div>
              <h1 className="welcome-title">Ask grounded questions about any document.</h1>
              <p className="welcome-desc">
                Upload a PDF or TXT file. DocuChat AI parses it locally in your browser, splits it
                into overlapping 500-word chunks, ranks the top 3 relevant excerpts, and streams
                cited Gemini answers with strict anti-hallucination guardrails.
              </p>
            </div>

            <div className="welcome-dropzone-area">
              <FileDropzone
                onFileSelected={onFileSelected}
                isProcessing={isProcessingFile}
                progress={parseProgress}
                error={uploadError}
              />

              <div className="welcome-or-row">
                <span className="welcome-divider-line" />
                <span className="welcome-or-text">or try instantly</span>
                <span className="welcome-divider-line" />
              </div>

              <button
                type="button"
                className="primary-outline-btn"
                onClick={onLoadSample}
                disabled={isProcessingFile}
              >
                <Sparkles size={15} />
                <span>Load Sample Banking Policy (NovaBank 2026)</span>
              </button>
            </div>

            <div className="how-it-works-grid">
              <div className="step-card">
                <div className="step-icon">
                  <FileUp size={17} />
                </div>
                <div className="step-title">1. Parse Locally</div>
                <p className="step-desc">
                  PDF text extracted page-by-page with <code>pdfjs-dist</code> right inside your
                  browser. Nothing uploaded to a backend.
                </p>
              </div>
              <div className="step-card">
                <div className="step-icon">
                  <FileSearch size={17} />
                </div>
                <div className="step-title">2. Chunk &amp; Retrieve Top 3</div>
                <p className="step-desc">
                  Overlapping ~500-word chunks (50-word overlap) ranked with hybrid BM25 + TF-IDF
                  cosine similarity.
                </p>
              </div>
              <div className="step-card">
                <div className="step-icon">
                  <ShieldCheck size={17} />
                </div>
                <div className="step-title">3. Cited Gemini Answers</div>
                <p className="step-desc">
                  Streaming answers grounded strictly in retrieved context with clickable{' '}
                  <code>[Chunk N]</code> citations.
                </p>
              </div>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="doc-ready-wrap">
            <div className="doc-ready-icon">
              <Sparkles size={22} />
            </div>
            <h2 className="doc-ready-title">Document ready to query</h2>
            <p className="doc-ready-desc">
              Indexed <strong>{document.name}</strong> into{' '}
              <strong>{document.chunks.length}</strong> overlapping{' '}
              {document.chunks.length === 1 ? 'chunk' : 'chunks'} (
              {document.wordCount.toLocaleString()} words). Every answer will cite exact source
              chunks and refuse to guess outside the text.
            </p>

            {starterQuestions.length > 0 && (
              <div className="starter-grid">
                {starterQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="starter-card"
                    disabled={isGenerating}
                    onClick={() => onSend(q)}
                  >
                    <span>{q}</span>
                    <ArrowUp size={14} className="starter-arrow" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="messages-container">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                isSelectedContext={msg.id === selectedMessageId}
                activeChunkIndex={activeChunkIndex}
                onCitationClick={onCitationClick}
                onInspectContext={onInspectContext}
              />
            ))}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="composer-wrap">
        <div className={`composer-box ${!document ? 'is-disabled' : ''}`}>
          <textarea
            ref={textareaRef}
            rows={1}
            value={inputValue}
            onChange={(e) => {
              onInputChange(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              document
                ? `Ask anything about ${document.name}…`
                : 'Upload a PDF or TXT document first to start chatting…'
            }
            disabled={!document || isGenerating}
            className="composer-textarea"
          />

          {isGenerating ? (
            <button
              type="button"
              className="send-btn is-stop"
              onClick={onStopStreaming}
              title="Stop generating"
              aria-label="Stop generating"
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              className="send-btn"
              onClick={() => {
                onSend();
                if (textareaRef.current) textareaRef.current.style.height = 'auto';
              }}
              disabled={!canSend}
              title="Send question (Enter)"
              aria-label="Send question"
            >
              <ArrowUp size={17} />
            </button>
          )}
        </div>
        <div className="composer-hint">
          Press <strong>Enter</strong> to send · <strong>Shift + Enter</strong> for new line ·
          Answers are strictly grounded in the top 3 retrieved chunks · Built by{' '}
          <a
            href="https://github.com/TAPRB/docuchat-ai"
            target="_blank"
            rel="noreferrer"
            className="footer-credit-link"
          >
            Tuhin Paul
          </a>
        </div>
      </div>
    </main>
  );
};
