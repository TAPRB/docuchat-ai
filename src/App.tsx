/**
 * DocuChat AI — Client-Side RAG Document Q&A App
 * Developer: Tuhin Paul (@TAPRB) — https://github.com/TAPRB/docuchat-ai
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import { DocumentSidebar } from './components/DocumentSidebar';
import { ChatView } from './components/ChatView';
import { ContextDrawer } from './components/ContextDrawer';
import { parseUploadedFile } from './services/fileParser';
import { chunkPages } from './services/chunker';
import { buildSearchIndex, retrieveTopChunks, type SearchIndex } from './services/retriever';
import {
  ANTI_HALLUCINATION_FALLBACK,
  GEMINI_MODEL,
  extractCitedChunks,
  getEnvApiKey,
  isFallbackResponse,
  streamGroundedAnswer,
} from './services/gemini';
import {
  SAMPLE_DOCUMENT_CONTENT,
  SAMPLE_DOCUMENT_NAME,
  SAMPLE_STARTER_QUESTIONS,
} from './data/sampleDocument';
import {
  CHUNKING_CONFIG,
  type ChatMessage,
  type DocumentChunk,
  type ParseProgress,
  type ProcessedDocument,
} from './types/rag';

const GENERIC_STARTER_QUESTIONS = [
  'Summarize the main topics covered in this document.',
  'What are the most important rules, requirements, or key figures mentioned?',
  'Who is responsible or what actions are described?',
  'What is the stock ticker symbol of the author’s company?',
];

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    const stored = window.localStorage.getItem('docuchat-theme');
    if (stored === 'light' || stored === 'dark') return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [document, setDocument] = useState<ProcessedDocument | null>(null);
  const [searchIndex, setSearchIndex] = useState<SearchIndex | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');

  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [parseProgress, setParseProgress] = useState<ParseProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 960 : true
  );
  const [isContextOpen, setIsContextOpen] = useState(false);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [highlightedChunkIndex, setHighlightedChunkIndex] = useState<number | null>(null);
  const [inspectedChunk, setInspectedChunk] = useState<DocumentChunk | null>(null);

  // Environment key preferred; optional ephemeral in-memory override for quick testing
  const envApiKey = useMemo(() => getEnvApiKey(), []);
  const [sessionApiKey, setSessionApiKey] = useState('');
  const activeApiKey = envApiKey || sessionApiKey.trim();

  useEffect(() => {
    window.document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('docuchat-theme', theme);
  }, [theme]);

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
  }, []);

  const resetForNewDocument = useCallback(() => {
    stopStreaming();
    setMessages([]);
    setInputValue('');
    setSelectedMessageId(null);
    setHighlightedChunkIndex(null);
    setInspectedChunk(null);
    setUploadError(null);
  }, [stopStreaming]);

  const handleFileSelected = useCallback(
    async (file: File) => {
      resetForNewDocument();
      setIsProcessingFile(true);
      setParseProgress({ percent: 5, status: 'Reading file...' });

      try {
        const parsed = await parseUploadedFile(file, setParseProgress);
        setParseProgress({ percent: 96, status: 'Chunking & building search index...' });

        const chunks = chunkPages(
          parsed.pages,
          CHUNKING_CONFIG.targetWords,
          CHUNKING_CONFIG.overlapWords
        );
        const index = buildSearchIndex(chunks);

        const processed: ProcessedDocument = {
          id: createId('doc'),
          name: parsed.name,
          fileType: parsed.fileType,
          fileSize: parsed.fileSize,
          pageCount: parsed.pageCount,
          wordCount: parsed.totalWords,
          chunks,
          processedAt: Date.now(),
          isSample: false,
        };

        setDocument(processed);
        setSearchIndex(index);
        setIsContextOpen(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to parse document.';
        setUploadError(msg);
      } finally {
        setIsProcessingFile(false);
        setParseProgress(null);
      }
    },
    [resetForNewDocument]
  );

  const handleLoadSample = useCallback(() => {
    resetForNewDocument();
    const words = SAMPLE_DOCUMENT_CONTENT.trim().split(/\s+/).length;
    const chunks = chunkPages(
      [{ pageNumber: 1, text: SAMPLE_DOCUMENT_CONTENT.trim(), wordCount: words }],
      CHUNKING_CONFIG.targetWords,
      CHUNKING_CONFIG.overlapWords
    );
    const index = buildSearchIndex(chunks);

    setDocument({
      id: createId('sample'),
      name: SAMPLE_DOCUMENT_NAME,
      fileType: 'txt',
      fileSize: new Blob([SAMPLE_DOCUMENT_CONTENT]).size,
      pageCount: 1,
      wordCount: words,
      chunks,
      processedAt: Date.now(),
      isSample: true,
    });
    setSearchIndex(index);
    setIsContextOpen(false);
  }, [resetForNewDocument]);

  const handleRemoveDocument = useCallback(() => {
    resetForNewDocument();
    setDocument(null);
    setSearchIndex(null);
    setIsContextOpen(false);
  }, [resetForNewDocument]);

  const handleClearChat = useCallback(() => {
    stopStreaming();
    setMessages([]);
    setSelectedMessageId(null);
    setHighlightedChunkIndex(null);
    setInspectedChunk(null);
    setIsContextOpen(false);
  }, [stopStreaming]);

  const handleSend = useCallback(
    async (overrideQuestion?: string) => {
      const question = (overrideQuestion ?? inputValue).trim();
      if (!question || !document || !searchIndex || isGenerating) return;

      setInputValue('');
      setInspectedChunk(null);
      setHighlightedChunkIndex(null);

      // Step 1: Retrieve top 3 most relevant chunks client-side
      const retrieval = retrieveTopChunks(searchIndex, question, CHUNKING_CONFIG.topK);

      const userMsgId = createId('usr');
      const assistantMsgId = createId('ast');

      const userMessage: ChatMessage = {
        id: userMsgId,
        role: 'user',
        content: question,
        timestamp: Date.now(),
      };

      const placeholderAssistant: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        retrieval,
        isStreaming: true,
        model: GEMINI_MODEL,
      };

      setMessages((prev) => [...prev, userMessage, placeholderAssistant]);
      setSelectedMessageId(assistantMsgId);

      // Close sidebar on mobile after sending so chat is unobstructed
      if (window.innerWidth < 960) {
        setIsSidebarOpen(false);
      }

      // Guard if API key is missing
      if (!activeApiKey) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  isStreaming: false,
                  error:
                    'Missing Gemini API key. Add VITE_GEMINI_API_KEY to a .env file and restart Vite, or click "Set key" in the sidebar for temporary session testing.',
                }
              : m
          )
        );
        return;
      }

      // Strict anti-hallucination shortcut when zero query terms matched AND not a broad query
      if (!retrieval.hasRelevantMatches && !retrieval.isBroadQuery) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: ANTI_HALLUCINATION_FALLBACK,
                  isStreaming: false,
                  isFallback: true,
                  latencyMs: Math.round(retrieval.durationMs),
                  citedChunks: [],
                }
              : m
          )
        );
        return;
      }

      setIsGenerating(true);
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const startedAt = performance.now();

      try {
        const { text, promptPreview } = await streamGroundedAnswer({
          apiKey: activeApiKey,
          documentName: document.name,
          question,
          retrieval,
          signal: controller.signal,
          onToken: (fullText) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, content: fullText } : m))
            );
          },
        });

        const latencyMs = Math.round(performance.now() - startedAt);
        const citedChunks = extractCitedChunks(text);
        const fallback = isFallbackResponse(text);

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: text,
                  promptPreview,
                  isStreaming: false,
                  isFallback: fallback,
                  latencyMs,
                  citedChunks,
                }
              : m
          )
        );
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Unexpected error while contacting Gemini.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  isStreaming: false,
                  error: errorMessage,
                }
              : m
          )
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsGenerating(false);
      }
    },
    [activeApiKey, document, inputValue, isGenerating, searchIndex]
  );

  const handleCitationClick = useCallback((messageId: string, chunkIndex: number) => {
    setInspectedChunk(null);
    setSelectedMessageId(messageId);
    setHighlightedChunkIndex(chunkIndex);
    setIsContextOpen(true);
  }, []);

  const handleInspectContext = useCallback(
    (messageId: string) => {
      setInspectedChunk(null);
      if (selectedMessageId === messageId && isContextOpen) {
        setIsContextOpen(false);
      } else {
        setSelectedMessageId(messageId);
        setHighlightedChunkIndex(null);
        setIsContextOpen(true);
      }
    },
    [isContextOpen, selectedMessageId]
  );

  const handleInspectChunkFromSidebar = useCallback(
    (chunkIndex: number) => {
      if (!document) return;
      const chunk = document.chunks.find((c) => c.index === chunkIndex);
      if (!chunk) return;
      setInspectedChunk(chunk);
      setHighlightedChunkIndex(chunk.index);
      setIsContextOpen(true);
      if (window.innerWidth < 1180) {
        setIsSidebarOpen(false);
      }
    },
    [document]
  );

  const selectedMessage = useMemo(() => {
    if (selectedMessageId) {
      return messages.find((m) => m.id === selectedMessageId && m.retrieval) ?? null;
    }
    return [...messages].reverse().find((m) => m.role === 'assistant' && m.retrieval) ?? null;
  }, [messages, selectedMessageId]);

  const starterQuestions = document?.isSample
    ? SAMPLE_STARTER_QUESTIONS
    : document
    ? GENERIC_STARTER_QUESTIONS
    : [];

  return (
    <div className="app-shell">
      <Header
        document={document}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((v) => !v)}
        isContextOpen={isContextOpen}
        onToggleContext={() => setIsContextOpen((v) => !v)}
        retrievedCount={selectedMessage?.retrieval?.chunks.length ?? 0}
        hasMessages={messages.length > 0}
        onClearChat={handleClearChat}
      />

      <div className="app-workspace">
        <DocumentSidebar
          isOpen={isSidebarOpen}
          onCloseMobile={() => setIsSidebarOpen(false)}
          document={document}
          onFileSelected={handleFileSelected}
          onLoadSample={handleLoadSample}
          onRemoveDocument={handleRemoveDocument}
          isProcessing={isProcessingFile}
          progress={parseProgress}
          uploadError={uploadError}
          hasEnvKey={Boolean(envApiKey)}
          sessionApiKey={sessionApiKey}
          onSessionApiKeyChange={setSessionApiKey}
          suggestedQuestions={starterQuestions}
          onSuggestedQuestionClick={(q) => handleSend(q)}
          disabledChat={isGenerating || !document}
          onInspectChunk={handleInspectChunkFromSidebar}
        />

        <ChatView
          document={document}
          messages={messages}
          inputValue={inputValue}
          onInputChange={setInputValue}
          onSend={handleSend}
          onStopStreaming={stopStreaming}
          isGenerating={isGenerating}
          isApiKeyMissing={!activeApiKey}
          selectedMessageId={selectedMessage?.id ?? null}
          activeChunkIndex={highlightedChunkIndex}
          onCitationClick={handleCitationClick}
          onInspectContext={handleInspectContext}
          onFileSelected={handleFileSelected}
          onLoadSample={handleLoadSample}
          isProcessingFile={isProcessingFile}
          parseProgress={parseProgress}
          uploadError={uploadError}
          starterQuestions={starterQuestions}
        />

        <ContextDrawer
          isOpen={isContextOpen}
          onClose={() => setIsContextOpen(false)}
          retrieval={selectedMessage?.retrieval ?? null}
          promptPreview={selectedMessage?.promptPreview}
          highlightedChunkIndex={highlightedChunkIndex}
          inspectedChunk={inspectedChunk}
          onClearInspectedChunk={() => setInspectedChunk(null)}
        />
      </div>
    </div>
  );
};

export default App;
