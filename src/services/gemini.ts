import { GoogleGenAI } from '@google/genai';
import type { RetrievalResult } from '../types/rag';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const ANTI_HALLUCINATION_FALLBACK =
  'I could not find the answer to this question in the provided document.';

const SYSTEM_INSTRUCTION = `You are DocuChat AI, a strict, accurate document Q&A assistant using Retrieval-Augmented Generation (RAG).

CRITICAL GROUNDING RULES:
1. Answer ONLY using facts explicitly stated in the provided <retrieved_context> excerpts. Do NOT use outside knowledge, assumptions, or extrapolations.
2. Cite EVERY factual claim inline using the exact bracket format [Chunk N] (for example, [Chunk 1] or [Chunk 3]). When multiple chunks support a claim, cite them as separate brackets like [Chunk 1] [Chunk 3].
3. Only cite chunk numbers that actually appear in <retrieved_context>.
4. If the provided chunks do NOT contain enough information to answer the question, reply with this exact sentence first:
"${ANTI_HALLUCINATION_FALLBACK}"
Do not guess, speculate, or invent an answer from general knowledge.
5. Keep answers clear, well-structured, and concise. Use bullet points or short Markdown tables when comparing multiple items.`;

export function getEnvApiKey(): string {
  const raw = import.meta.env.VITE_GEMINI_API_KEY;
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'your_actual_api_key_here') return '';
  return trimmed;
}

export function buildContextPrompt(
  documentName: string,
  question: string,
  retrieval: RetrievalResult
): string {
  const chunkBlocks = retrieval.chunks
    .map((item) => {
      const { chunk, score } = item;
      const pageLabel =
        chunk.pageStart === chunk.pageEnd
          ? `Page ${chunk.pageStart}`
          : `Pages ${chunk.pageStart}–${chunk.pageEnd}`;
      return [
        `--- [Chunk ${chunk.index}] (${pageLabel} | Words ${chunk.startWord}–${chunk.endWord} | Relevance: ${score}%) ---`,
        chunk.text,
      ].join('\n');
    })
    .join('\n\n');

  return [
    `<document_name>${documentName}</document_name>`,
    '',
    '<retrieved_context>',
    chunkBlocks || '(No matching chunks retrieved.)',
    '</retrieved_context>',
    '',
    `<user_question>${question}</user_question>`,
    '',
    'Answer strictly based on <retrieved_context> and include inline [Chunk N] citations for every factual claim.',
  ].join('\n');
}

/**
 * Extracts all unique chunk numbers referenced via [Chunk N] or [Chunk 1, Chunk 3]
 * or [Chunk 1, 3] inside an assistant answer.
 */
export function extractCitedChunks(text: string): number[] {
  const found = new Set<number>();
  const pattern = /\[Chunk\s+\d+(?:\s*[,;&]\s*(?:Chunk\s+)?\d+)*\]/gi;
  const matches = text.match(pattern);
  if (!matches) return [];

  for (const tag of matches) {
    const nums = tag.match(/\d+/g);
    if (!nums) continue;
    for (const numStr of nums) {
      const n = Number.parseInt(numStr, 10);
      if (Number.isFinite(n) && n > 0) {
        found.add(n);
      }
    }
  }

  return Array.from(found).sort((a, b) => a - b);
}

export function isFallbackResponse(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  return (
    normalized.startsWith(ANTI_HALLUCINATION_FALLBACK.toLowerCase()) ||
    normalized.includes('could not find the answer to this question in the provided document') ||
    normalized.includes('not found in the provided document') ||
    normalized.includes('not mentioned in the provided context') ||
    normalized.includes('does not contain information about')
  );
}

function extractCleanErrorMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    const inner = parsed?.error?.message;
    if (typeof inner === 'string') {
      try {
        const nested = JSON.parse(inner) as { error?: { message?: string } };
        if (typeof nested?.error?.message === 'string') {
          return nested.error.message;
        }
      } catch {
        // inner is plain text
      }
      return inner;
    }
  } catch {
    // not JSON
  }
  return raw;
}

function formatGeminiError(error: unknown): string {
  const rawMsg = error instanceof Error ? error.message : String(error);
  const msg = extractCleanErrorMessage(rawMsg);
  const lower = rawMsg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('401')) {
    return 'Invalid Gemini API key. Please check VITE_GEMINI_API_KEY in your .env file and restart the dev server.';
  }
  if (lower.includes('403') || lower.includes('permission')) {
    return 'Gemini API access denied (403). Verify that your API key is active and has permission for Gemini models.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('rate limit')) {
    return 'Gemini API rate limit reached (429). Please wait a moment and try your question again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error contacting the Gemini API. Please check your internet connection and try again.';
  }
  return `Gemini API error: ${msg}`;
}

export interface StreamAnswerOptions {
  apiKey: string;
  documentName: string;
  question: string;
  retrieval: RetrievalResult;
  signal?: AbortSignal;
  onToken: (fullText: string) => void;
}

export async function streamGroundedAnswer({
  apiKey,
  documentName,
  question,
  retrieval,
  signal,
  onToken,
}: StreamAnswerOptions): Promise<{ text: string; promptPreview: string }> {
  const promptPreview = buildContextPrompt(documentName, question, retrieval);

  const ai = new GoogleGenAI({ apiKey });

  let fullText = '';

  try {
    const responseStream = await ai.models.generateContentStream({
      model: GEMINI_MODEL,
      contents: promptPreview,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.2,
      },
    });

    for await (const chunk of responseStream) {
      if (signal?.aborted) {
        break;
      }
      const delta = chunk.text ?? '';
      if (delta) {
        fullText += delta;
        onToken(fullText);
      }
    }

    if (!fullText.trim() && !signal?.aborted) {
      fullText = ANTI_HALLUCINATION_FALLBACK;
      onToken(fullText);
    }

    return { text: fullText, promptPreview };
  } catch (err) {
    if (signal?.aborted) {
      return { text: fullText, promptPreview };
    }
    throw new Error(formatGeminiError(err));
  }
}
