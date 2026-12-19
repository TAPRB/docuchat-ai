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

## User Manual (How to Use DocuChat AI)

Whether you're opening the **[Live Demo](https://docuchat-ai-imoj.vercel.app)** or running locally, follow these steps:

### 1. Add a Gemini API Key *(Live Demo)*
- If you see the amber **"Gemini API key not configured"** banner, get a free key from [Google AI Studio](https://aistudio.google.com/apikey).
- Open the left sidebar (panel icon in the top-left if collapsed), click **Set key** at the bottom, and paste your key.
- Your key is kept **in memory only** for the current browser tab — it is never saved to `localStorage`, cookies, or sent to any third-party server other than Google's Gemini API.
- *(When running locally, put `VITE_GEMINI_API_KEY=...` in `.env` and restart Vite so you don't need to paste it each time.)*

### 2. Load a Document
- **Upload your own file:** Drag and drop any text-based **`.pdf`** or **`.txt`** file (max **25 MB**) onto the upload box, or click it to browse your device. Parsing runs 100% locally in your browser.
- **Try instantly:** Click **Load Sample Banking Policy (NovaBank 2026)** to load a built-in 1,455-word policy document (3 overlapping chunks).
- Once indexed, the left sidebar shows **Pages**, **Words**, **Chunks**, and a clickable **Document Chunks** preview list.

### 3. Ask Questions
- Click any suggested starter prompt **or** type your question in the bottom composer.
- Press **Enter** to send (**Shift + Enter** adds a new line).
- Answers stream in real time with a green **`Grounded in N retrieved chunks · M cited`** badge and response latency. Use the red **Stop** button to halt generation mid-stream.

### 4. Verify Citations & Inspect Retrieved Context
- Click any inline **`[Chunk N]`** chip inside an answer to automatically open the right-hand **Retrieved Context** drawer, scroll to that chunk, and highlight it.
- Inside the drawer you can inspect:
  - **Active Query** and client-side retrieval time (typically `< 2 ms`).
  - **Top 3 Chunks Sent to Gemini** with normalized match %, **BM25** and **TF-IDF cosine** scores, page numbers, and word ranges.
  - **Highlighted Query Terms** matched inside each chunk.
  - **View exact prompt sent to Gemini** (expandable at the bottom of the drawer) to audit the full RAG payload.
- You can also click **Retrieved Context** in the top header or **Inspect 3 retrieved chunks** below any answer to toggle the drawer manually.

### 5. Test the Anti-Hallucination Guardrail
- Ask something **not** covered in the document — for example, *"What is NovaBank's stock ticker symbol?"* or *"Who won the 2022 FIFA World Cup?"*
- Instead of guessing from general knowledge, the app shows an amber **`Anti-hallucination guard · Not found in document`** card with:
  > *"I could not find the answer to this question in the provided document."*

### 6. Controls & Tips
- **Replace / Remove Document:** Use the compact upload box in the left sidebar or click the trash icon on the document card (resets the chat automatically).
- **New Chat:** Click **New Chat** in the top bar to clear conversation history while keeping the same document loaded.
- **Copy Answer:** Click **Copy** under any AI message to copy its Markdown text.
- **Light / Dark Mode:** Toggle the moon/sun icon in the top-right corner (preference is saved locally).

### Troubleshooting

| Issue | Fix |
| --- | --- |
| *"No selectable text was found in this PDF"* | The PDF is scanned/image-only. Upload a text-based PDF or a `.txt` file (OCR is not performed client-side). |
| *"File exceeds the 25 MB limit"* | Compress or split the PDF, or extract the relevant text into a `.txt` file. |
| *Invalid API key / 401 / 403* | Double-check your key from [Google AI Studio](https://aistudio.google.com/apikey) (no extra spaces). If editing `.env`, restart `npm run dev`. |
| *Rate limit reached (429)* | Free-tier Gemini keys have per-minute limits. Wait ~30–60 seconds and retry. |
| *Model not found (404)* | Ensure your key has access to `gemini-3.5-flash-lite` (configured in `src/services/gemini.ts`). |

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

### Automated Unit Tests

Run the Vitest suite covering the overlapping chunker, hybrid BM25 + TF-IDF retriever, citation parser, prompt builder, and anti-hallucination fallback detection:

```bash
npm test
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

---

## Author

**Tuhin Paul** — Frontend Lead & UI Architect (Senior Associate)  
10+ years of experience specializing in React.js, TypeScript, Redux, and AI/RAG UI integration · Kolkata, India

- LinkedIn: [linkedin.com/in/tuhin-paul-b4962147](https://www.linkedin.com/in/tuhin-paul-b4962147/)
- GitHub: [@TAPRB](https://github.com/TAPRB)
- Repository: [TAPRB/docuchat-ai](https://github.com/TAPRB/docuchat-ai)
- Live Demo: [docuchat-ai-imoj.vercel.app](https://docuchat-ai-imoj.vercel.app)

---

## License

This project is licensed under the [MIT License](LICENSE) — Copyright © 2026 Tuhin Paul.
