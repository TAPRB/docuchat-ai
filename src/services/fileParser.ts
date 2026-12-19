import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import type { DocumentFileType, ParseProgress, ParsedPage } from '../types/rag';

GlobalWorkerOptions.workerSrc = workerUrl;

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface ParsedDocumentRaw {
  name: string;
  fileType: DocumentFileType;
  fileSize: number;
  pageCount: number;
  pages: ParsedPage[];
  totalWords: number;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function detectFileType(file: File): DocumentFileType | null {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    return 'pdf';
  }
  if (lowerName.endsWith('.txt') || file.type === 'text/plain') {
    return 'txt';
  }
  return null;
}

interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
}

async function parsePdfFile(
  file: File,
  onProgress?: (progress: ParseProgress) => void
): Promise<ParsedDocumentRaw> {
  onProgress?.({ percent: 8, status: 'Loading PDF binary...' });
  const arrayBuffer = await file.arrayBuffer();

  onProgress?.({ percent: 18, status: 'Initializing PDF parser...' });
  const loadingTask = getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  const pageCount = pdf.numPages;
  if (pageCount === 0) {
    throw new Error('This PDF contains no pages.');
  }

  const pages: ParsedPage[] = [];
  let totalWords = 0;

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const pct = Math.round(20 + (pageNum / pageCount) * 70);
    onProgress?.({
      percent: pct,
      status: `Extracting text from page ${pageNum} of ${pageCount}...`,
    });

    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    let pageText = '';
    let lastY: number | null = null;

    for (const rawItem of textContent.items) {
      const item = rawItem as PdfTextItemLike;
      if (typeof item.str !== 'string') continue;

      const currentY = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 6) {
        // Larger vertical gap suggests a paragraph break
        const isParagraphGap = Math.abs(currentY - lastY) > 18;
        if (!pageText.endsWith('\n')) {
          pageText += isParagraphGap ? '\n\n' : '\n';
        }
      } else if (
        pageText.length > 0 &&
        !pageText.endsWith(' ') &&
        !pageText.endsWith('\n') &&
        item.str.length > 0 &&
        !item.str.startsWith(' ')
      ) {
        pageText += ' ';
      }

      pageText += item.str;
      if (item.hasEOL) {
        pageText += '\n';
      }
      if (currentY !== null) {
        lastY = currentY;
      }
    }

    const cleaned = normalizeWhitespace(pageText);
    const words = countWords(cleaned);
    totalWords += words;
    pages.push({ pageNumber: pageNum, text: cleaned, wordCount: words });

    page.cleanup();
  }

  await pdf.destroy();

  if (totalWords === 0) {
    throw new Error(
      'No selectable text was found in this PDF. It may be a scanned or image-only document — please upload a text-based PDF or TXT file.'
    );
  }

  onProgress?.({ percent: 94, status: 'Finalizing extracted text...' });

  return {
    name: file.name,
    fileType: 'pdf',
    fileSize: file.size,
    pageCount,
    pages,
    totalWords,
  };
}

async function parseTxtFile(
  file: File,
  onProgress?: (progress: ParseProgress) => void
): Promise<ParsedDocumentRaw> {
  onProgress?.({ percent: 35, status: 'Reading text file...' });
  const rawText = await file.text();
  const cleaned = normalizeWhitespace(rawText);
  const totalWords = countWords(cleaned);

  if (totalWords === 0) {
    throw new Error('This text file appears to be empty.');
  }

  onProgress?.({ percent: 90, status: 'Preparing text for chunking...' });

  return {
    name: file.name,
    fileType: 'txt',
    fileSize: file.size,
    pageCount: 1,
    pages: [{ pageNumber: 1, text: cleaned, wordCount: totalWords }],
    totalWords,
  };
}

export async function parseUploadedFile(
  file: File,
  onProgress?: (progress: ParseProgress) => void
): Promise<ParsedDocumentRaw> {
  const fileType = detectFileType(file);
  if (!fileType) {
    throw new Error(
      'Unsupported file format. Please upload a PDF (.pdf) or plain text (.txt) file.'
    );
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      'File exceeds the 25 MB limit. Please upload a smaller PDF or TXT file.'
    );
  }

  if (fileType === 'pdf') {
    return parsePdfFile(file, onProgress);
  }

  return parseTxtFile(file, onProgress);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
