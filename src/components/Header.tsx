import React from 'react';
import {
  FileText,
  Layers,
  Moon,
  PanelLeft,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { ProcessedDocument } from '../types/rag';

interface HeaderProps {
  document: ProcessedDocument | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isContextOpen: boolean;
  onToggleContext: () => void;
  retrievedCount: number;
  hasMessages: boolean;
  onClearChat: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  document,
  theme,
  onToggleTheme,
  isSidebarOpen,
  onToggleSidebar,
  isContextOpen,
  onToggleContext,
  retrievedCount,
  hasMessages,
  onClearChat,
}) => {
  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className={`icon-btn ${isSidebarOpen ? 'is-active' : ''}`}
          onClick={onToggleSidebar}
          title={isSidebarOpen ? 'Hide document panel' : 'Show document panel'}
          aria-label="Toggle document sidebar"
        >
          <PanelLeft size={18} />
        </button>

        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Sparkles size={16} />
          </div>
          <div className="brand-text">
            <span className="brand-name">DocuChat AI</span>
            <span className="brand-badge">RAG Demo</span>
          </div>
        </div>

        {document && (
          <div className="header-doc-pill" title={document.name}>
            <FileText size={13} aria-hidden="true" />
            <span className="header-doc-name">{document.name}</span>
            <span className="header-doc-meta">
              {document.chunks.length} {document.chunks.length === 1 ? 'chunk' : 'chunks'}
            </span>
          </div>
        )}
      </div>

      <div className="header-right">
        {hasMessages && (
          <button
            type="button"
            className="header-action-btn"
            onClick={onClearChat}
            title="Start a new chat session"
          >
            <RotateCcw size={14} />
            <span className="hide-sm">New Chat</span>
          </button>
        )}

        <button
          type="button"
          className={`header-action-btn context-toggle-btn ${
            isContextOpen ? 'is-active' : ''
          }`}
          onClick={onToggleContext}
          title={
            isContextOpen
              ? 'Collapse Retrieved Context drawer'
              : 'Open Retrieved Context drawer'
          }
        >
          <Layers size={14} />
          <span className="hide-sm">Retrieved Context</span>
          {retrievedCount > 0 && <span className="count-badge">{retrievedCount}</span>}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          aria-label="Toggle color theme"
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </div>
    </header>
  );
};
