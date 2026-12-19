import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Layers,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type { ChatMessage } from '../types/rag';
import { MarkdownWithCitations } from './MarkdownWithCitations';

interface MessageBubbleProps {
  message: ChatMessage;
  isSelectedContext: boolean;
  activeChunkIndex: number | null;
  onCitationClick: (messageId: string, chunkIndex: number) => void;
  onInspectContext: (messageId: string) => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isSelectedContext,
  activeChunkIndex,
  onCitationClick,
  onInspectContext,
}) => {
  const [copied, setCopied] = useState(false);

  if (message.role === 'user') {
    return (
      <div className="msg-row msg-user">
        <div className="msg-bubble-user">{message.content}</div>
        <div className="avatar avatar-user" aria-hidden="true">
          <User size={15} />
        </div>
      </div>
    );
  }

  const retrievedChunks = message.retrieval?.chunks ?? [];
  const validChunkIndices = new Set(retrievedChunks.map((rc) => rc.chunk.index));
  const citedCount = message.citedChunks?.length ?? 0;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  return (
    <div className={`msg-row msg-assistant ${isSelectedContext ? 'is-context-selected' : ''}`}>
      <div className="avatar avatar-ai" aria-hidden="true">
        <Sparkles size={15} />
      </div>

      <div
        className={`msg-card-ai ${message.isFallback ? 'is-fallback' : ''} ${
          message.error ? 'is-error' : ''
        }`}
      >
        {/* Grounding Status Header */}
        {!message.error && (
          <div className="msg-status-bar">
            {message.isStreaming ? (
              <span className="status-pill is-streaming">
                <span className="pulse-dot" />
                Generating grounded answer…
              </span>
            ) : message.isFallback ? (
              <span className="status-pill is-fallback">
                <AlertTriangle size={12} />
                Anti-hallucination guard · Not found in document
              </span>
            ) : (
              <span className="status-pill is-grounded">
                <ShieldCheck size={12} />
                Grounded in {retrievedChunks.length} retrieved{' '}
                {retrievedChunks.length === 1 ? 'chunk' : 'chunks'}
                {citedCount > 0 ? ` · ${citedCount} cited` : ''}
              </span>
            )}

            {message.retrieval && (
              <span className="retrieval-timing">
                Retrieved in {message.retrieval.durationMs} ms
              </span>
            )}
          </div>
        )}

        {/* Answer Content */}
        {message.error ? (
          <div className="msg-error-body">
            <AlertTriangle size={16} className="error-icon" />
            <div>
              <strong>Could not generate answer</strong>
              <p>{message.error}</p>
            </div>
          </div>
        ) : message.content ? (
          <div className={`msg-body ${message.isStreaming ? 'is-streaming-cursor' : ''}`}>
            <MarkdownWithCitations
              content={message.content}
              validChunkIndices={validChunkIndices}
              onCitationClick={(idx) => onCitationClick(message.id, idx)}
              activeChunkIndex={isSelectedContext ? activeChunkIndex : null}
            />
          </div>
        ) : message.isStreaming ? (
          <div className="thinking-dots" aria-label="Waiting for response">
            <span />
            <span />
            <span />
          </div>
        ) : null}

        {/* Footer Actions */}
        {!message.isStreaming && (
          <div className="msg-footer">
            <div className="msg-footer-left">
              {message.retrieval && retrievedChunks.length > 0 && (
                <button
                  type="button"
                  className={`inspect-btn ${isSelectedContext ? 'is-active' : ''}`}
                  onClick={() => onInspectContext(message.id)}
                >
                  <Layers size={12} />
                  <span>
                    {isSelectedContext ? 'Viewing' : 'Inspect'} {retrievedChunks.length}{' '}
                    retrieved {retrievedChunks.length === 1 ? 'chunk' : 'chunks'}
                  </span>
                </button>
              )}

              {message.content && !message.error && (
                <button type="button" className="copy-btn" onClick={handleCopy}>
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>

            {message.latencyMs !== undefined && !message.error && (
              <span className="msg-meta-right">
                {message.model} · {(message.latencyMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
