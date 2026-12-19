# DocuChat AI — Client-Side RAG Demo

**[Live Demo](https://docuchat-ai-imoj.vercel.app)** · **[GitHub Repository](https://github.com/TAPRB/docuchat-ai)**

A clean, modern **Retrieval-Augmented Generation (RAG)** web app built with **React**, **TypeScript**, **Vite**, **`pdfjs-dist`**, and the **Google Gemini API (`@google/genai`)**.

Upload any **PDF** or **TXT** document (or load the built-in sample banking policy) and ask questions. Every step of parsing, chunking, and retrieval runs **100% locally in your browser**, and answers stream directly from Gemini with clickable inline source citations and strict anti-hallucination guardrails.

---

## Features

- **Drag-and-Drop Upload (PDF & TXT):** Client-side text extraction powered by `pdfjs-dist` with page tracking, progress feedback, scanned-PDF detection, and a 25 MB safety limit.
- **Overlapping Chunking (~500 words, 50-word overlap):** Splits document text into sliding-window chunks while retaining exact page numbers and word ranges (`Words 1–500`, `Words 451–950`, …).
- **Lightweight Client-Side Retriever (Top 3):** Builds an in-memory **hybrid BM25 + TF-IDF cosine similarity + bigram phrase** search index with stopword filtering and lightweight suffix stemming — zero backend, zero vector database required.
- **Grounded Streaming Gemini Answers:** Integrates `@google/genai` (`gemini-3.5-flash-lite`) via `generateContentStream` with low temperature (`0.2`) and strict grounding instructions.
- **Interactive Inline Citations:** Renders `[Chunk 1]`, `[Chunk 3]`, etc. as clickable chips that open the **Retrieved Context Drawer**, highlight the exact source chunk, and scroll it into view.
- **Collapsible Retrieved Context Drawer:** Inspect the exact top 3 chunks sent to the LLM, relevance percentages, BM25/cosine breakdown, highlighted matched query terms, and even the raw prompt payload.
- **Anti-Hallucination Guardrails:** Detects unanswerable questions at both retrieval and generation layers and displays a clear fallback notice instead of inventing answers.
- **Modern UI & Dark Mode:** Clean editorial layout, safe Markdown rendering (tables, lists, headings, code blocks — no `dangerouslySetInnerHTML`), stop-streaming button, copy action, and built-in sample document for instant demos.

---

## RAG Architecture

```mermaid
flowchart LR
    A["PDF / TXT Upload"] --> B["Client-Side Parser<br/>(pdfjs-dist / File.text)"]
    B --> C["Overlapping Chunker<br/>(~500 words, 50 overlap)"]
    C --> D["In-Memory Search Index<br/>(BM25 + TF-IDF + Bigrams)"]
    Q["User Question"] --> E["Top-3 Retriever"]
    D --> E
    E --> F["Retrieved Context Drawer<br/>(Inspect Chunks & Scores)"]
    E --> G["Gemini API Prompt<br/>(@google/genai, temp 0.2)"]
    G --> H["Streaming Grounded Answer<br/>with [Chunk N] Citations"]
```

### Project Structure

```text
src/
├── components/
│   ├── Header.tsx                 # Top bar, doc pill, drawer & theme toggles
│   ├── DocumentSidebar.tsx        # Upload panel, stats, chunk browser, key status
│   ├── FileDropzone.tsx           # Accessible drag-and-drop PDF/TXT uploader
│   ├── ChatView.tsx               # Welcome hero, starter prompts, chat composer
│   ├── MessageBubble.tsx          # Grounded status bar, streaming UI, actions
│   ├── MarkdownWithCitations.tsx  # Safe React markdown parser + [Chunk N] chips
│   └── ContextDrawer.tsx          # Collapsible top-3 context & prompt inspector
├── data/
│   └── sampleDocument.ts          # Built-in NovaBank 2026 policy for quick testing
├── services/
│   ├── fileParser.ts              # pdfjs-dist worker setup & text extraction
│   ├── chunker.ts                 # Sliding-window ~500-word / 50-overlap chunker
│   ├── retriever.ts               # BM25 + TF-IDF cosine + bigram top-3 retriever
│   └── gemini.ts                  # @google/genai streaming & anti-hallucination logic
├── types/
│   └── rag.ts                     # Shared TypeScript interfaces & config constants
├── App.tsx                        # Main state orchestration
├── main.tsx                       # Entry point
└── index.css                      # Design tokens, light/dark themes, responsive CSS
```

---

## Run Locally

### Prerequisites

- **Node.js 18+** (LTS recommended — download from [nodejs.org](https://nodejs.org/) or install via `winget install OpenJS.NodeJS.LTS` on Windows)
- A free **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)

### Setup Steps

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure your environment variable:**
   Copy `.env.example` to `.env` in the project root:
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*

   Then add your real Gemini API key:
   ```env
   VITE_GEMINI_API_KEY=your_actual_api_key_here
   ```
   > **Note:** `.env` is listed in `.gitignore` so your API key is never committed to Git.

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open the printed local URL (typically `http://localhost:5173`).

4. **Test the RAG pipeline:**
   - Upload any text-based PDF (such as a policy doc or your resume) or click **Load Sample Banking Policy**.
   - Ask a factual question to verify streaming answers and clickable `[Chunk N]` citation chips.
   - Click any `[Chunk N]` chip to inspect the exact chunk, scores, and highlighted query terms inside the **Retrieved Context** drawer.
   - Ask an unrelated question (e.g., *"What is NovaBank's stock ticker symbol?"*) to verify the anti-hallucination fallback message.

### Production Build

```bash
npm run build
npm run preview
```

---

## Deploy to Vercel

1. Push this folder to a GitHub repository (`.env` will be excluded automatically).
2. Import the repository in [Vercel](https://vercel.com/).
3. Framework Preset is auto-detected as **Vite** (`npm run build`, output directory `dist`).
4. Under **Environment Variables**, add `VITE_GEMINI_API_KEY` with your Gemini key (or leave it unset if you want visitors to paste their own key via the app's session-only **Set key** input).
5. Click **Deploy**.

> **Security Note:** Environment variables prefixed with `VITE_` are bundled into client-side JavaScript and visible in the browser. For personal demos and prototypes, restrict your API key's allowed HTTP referrers in Google Cloud / AI Studio or proxy requests through a lightweight serverless function (e.g., a Vercel API route) in production.

---

## Tech Stack

- **React 19** + **TypeScript 5**
- **Vite 6**
- **`pdfjs-dist`** (client-side PDF parsing via ES module worker)
- **`@google/genai`** (official Google Gemini SDK)
- **`lucide-react`** (icons)
