# Datagram

**An Instagram-style, mobile-first web app and AI Dataset Toolkit for discovering, previewing, comparing, loading, and citing real public datasets — with zero hardcoded or mock data.**

**Live App:** [https://datagram-steel.vercel.app](https://datagram-steel.vercel.app)

---

## Screenshots

### Home Feed & 14 Domain Stories

![Datagram Home Feed](docs/screenshots/home-feed.png)

### Relevance-Ranked Cross-Repository Search & Faceted Filters

![Datagram Smart Search](docs/screenshots/smart-search.png)

### Live Data Preview, Split Explorer & Column Schema

![Datagram Live Preview](docs/screenshots/live-preview.png)

### Ask This Dataset — Streaming Multi-Turn AI Chat (GFM Markdown & Tables)

![Datagram Ask AI Chat](docs/screenshots/ask-ai.png)

### Dataset Comparison & Benchmark Builder (`.docx`, `.md`, `.tex`, `.csv`, Bulk Citations)

![Datagram Comparison Builder](docs/screenshots/compare-builder.png)

---

## Features

### 9 Live Public Dataset Repositories (Zero Mock Data)

All datasets are fetched live behind `/api/feed`, normalized into a unified schema with deduplication, cursor pagination, caching (`node-cache`), and graceful per-source fallback:

1. **Hugging Face Hub** (`huggingface.co/api/datasets` + `datasets-server.huggingface.co` for live splits, sizes, column schemas, and first-row previews)
2. **OpenML** (`openml.org/api/v1/json/data/...` — tabular ML benchmarks with exact row, feature, and class counts)
3. **Zenodo** (`zenodo.org/api/records?type=dataset` — CERN scientific datasets with DOIs, checksums, and file manifests)
4. **Harvard Dataverse** (`dataverse.harvard.edu/api/search?type=dataset` — academic, medical, policy, and economics datasets with DOIs)
5. **Figshare** (`api.figshare.com/v2/articles/search` — multidisciplinary open research datasets)
6. **Dryad** (`datadryad.org/api/v2/search` — curated CC0 biology, ecology, and clinical science datasets)
7. **Data.gov** (`api.gsa.gov/technology/datagov/v4/search` — US federal, state, and municipal open government datasets, plus CKAN normalizer support)
8. **OpenAlex Datasets** (`api.openalex.org/works?filter=type:dataset` — citation-indexed scholarly research datasets)
9. **Kaggle** (optional via `KAGGLE_USERNAME` / `KAGGLE_KEY` — skipped cleanly if unconfigured)

### Instagram-Style Discovery & Mobile-First PWA

- **Responsive 3-Column Layout**: Desktop left navigation rail (`Datagram`, Home, Explore, Search, Compare, Saved, Domains, Profile, Theme toggle), centered `~470px` virtualized feed (`react-virtuoso`), and right rail with live **Trending Datasets** + **Suggested Domains**; mobile top bar, bottom tabs, safe-area padding, 16px inputs, pull-to-refresh, and persistent light/dark themes.
- **14 Domain / Modality Stories**: Gradient-ring stories (`LLM & NLP`, `Computer Vision`, `Video & 3D`, `Audio & Speech`, `Tabular ML`, `Medical & Bio`, `Multimodal`, `Code`, `Robotics`, `Time Series`, `Finance`, `Climate & Geo`, `RL`, `Social & Policy`) with an auto-advancing Story Viewer and 1-tap feed filtering.
- **Visual Dataset Cards**: Domain-themed specimen covers with live badges (`Rows / Size`, `Modality`, `License`, `Commercial OK`, `Live Preview`, `Downloads / Citations`) and 1-tap **AI Summary**, **Preview**, **Code**, **Cite**, **Like**, **Compare**, and **Save** actions.
- **5 Feed Tabs**: `For You`, `Trending`, `Most Downloaded`, `Latest`, and `Following`.

### Smart Multi-Word Search & Advanced Filters (`/search`, `/source/:source`, `/domain/:slug`)

- **Anchor-Aware Relevance Ranking**: Separates distinctive anchor terms from generic modifiers, runs anchor-assisted queries across strict upstream APIs, filters irrelevant distractors, and ranks exact + multi-term matches first.
- **Sorting**: `Top` (relevance), `Most Downloaded`, `Most Cited / Liked`, `Latest`.
- **Filters**: Repository, Domain, Modality (`Text`, `Image`, `Video`, `Audio`, `Tabular`, `Multimodal`, `Graph`), Task (`Classification`, `QA`, `Generation`, `Detection`, `Translation`, `Forecasting`, etc.), License (`Commercial-friendly`, `MIT`, `Apache-2.0`, `CC-BY`, `CC0`), Size bracket (`<10MB`, `10MB–1GB`, `1GB–100GB`, `100GB+`), Row range, Language, Has Live Preview, and Year range.

### AI Dataset Toolkit (Cards, `/assistant`, `/dataset/:id` & `/compare`)

Backed by a configurable multi-provider LLM router (rotating `GROQ_API_KEY_1..N` / `GROQ_API_KEYS` pool, OpenAI-compatible `LLM_API_KEY`, and `GEMINI_API_KEY` fallback, with graceful metadata fallback when unconfigured):

1. **AI Dataset Finder Chatbot (`/assistant` + global floating `AI Finder` drawer, `POST /api/discover`)**: Conversational multi-turn dataset discovery copilot that converts natural-language goals into targeted multi-query searches across all 9 live repositories, streams grounded Markdown comparisons via SSE, and renders clickable live dataset cards with 1-tap Preview, Code, Cite, Save, and batch Compare actions.
2. **Live Data Preview & Schema Explorer (`Preview` tab)**: Real sample rows, column types, null counts, split selectors (`train / val / test`), cell value inspector, and downloadable file manifests.
3. **1-Tap AI Dataset Breakdown (`POST /api/simplify`)**: ELI5 / Practitioner / Researcher synthesis covering Overview, **Schema & Splits**, **Best Use Cases**, **License & Commercial Safety**, and **Biases & Limitations** with Copy and browser TTS **Listen** playback.
4. **1-Tap Code Loader (`Load in Code`)**: Copy-ready snippets tailored to each dataset's exact ID, format, and URL for **Hugging Face `datasets`**, **Pandas**, **Polars**, **PyTorch `DataLoader`**, **DuckDB SQL**, and **`curl` / CLI**.
5. **Ask This Dataset (`POST /api/chat`, streaming SSE)**: Multi-turn AI chat grounded in the dataset's README, schema, splits, and sample rows with rendered GFM Markdown tables, copyable code blocks, and starter prompts.
6. **Dataset Comparison & Benchmark Builder (`/compare`, `POST /api/compare`)**: Compare 2–15 datasets selected from inline live search or Saved folders with an optional use-case focus prompt, generating a structured comparison matrix, recommendation summary, and gaps — exportable to **Word (`.docx`)**, **Markdown (`.md`)**, **LaTeX (`.tex`)**, **CSV (`.csv`)**, and bulk citations.
7. **9-Format Dataset Citations**: Single and bulk export in **APA 7th, IEEE, MLA 9th, Chicago, Harvard, Vancouver, BibTeX (`@dataset` / `@misc`), RIS, and CSL-JSON**, plus 1-click in-text citations.
8. **Library, Folders, Notes & Digests (`/saved`, `/profile`)**: Save datasets into custom folders, attach notes and custom tags, track explored datasets, and generate downloadable Daily/Weekly Markdown digests.

### SEO & Machine Discovery (Google Dataset Search Ready)

- Dynamic `schema.org/Dataset` JSON-LD injected on every `/dataset/:id` route
- Dynamic `/sitemap.xml`, `/feed.xml` (RSS 2.0), `/robots.txt`, `/llms.txt`, and `/opensearch.xml`
- Installable PWA (`manifest.webmanifest` + service worker)

---

## Tech Stack

| Layer                    | Technologies                                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend (`client/`)** | React 19, TypeScript, Vite 6, Tailwind CSS v4, TanStack Query, Zustand, Framer Motion, Lucide Icons, `react-virtuoso`, `react-markdown` + `remark-gfm`, `docx` |
| **Backend (`server/`)**  | Node 20+, Express, TypeScript, Zod, `node-cache`, `express-rate-limit`, Helmet, CORS, Compression                                                              |
| **Testing & Tooling**    | Vitest, Supertest, ESLint 9, Prettier, npm workspaces                                                                                                          |
| **Deployment**           | Vercel (`vercel.json` + `api/index.ts`)                                                                                                                        |

---

## Local Development

```bash
# 1. Install all workspace dependencies
npm install

# 2. Configure optional API keys (Groq / OpenAI-compatible / Gemini / OpenAlex / Kaggle)
cp .env.example .env

# 3. Start API server + Vite frontend concurrently
npm run dev
```

### Scripts

```bash
npm run dev         # Run Express API + Vite dev server concurrently
npm run format      # Format codebase with Prettier
npm run typecheck   # Run tsc --noEmit across server and client
npm run lint        # Run ESLint across the monorepo
npm test            # Run Vitest unit & validation test suites
npm run build       # Compile TypeScript server and production Vite client
```

---

## Environment Variables

See [`.env.example`](.env.example) for the complete list. Key options:

| Variable                                                                    | Description                                                                             |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `PORT`                                                                      | Local Express server port (default `3001`, e.g. `8787`)                                 |
| `LLM_PROVIDER`                                                              | Preferred provider: `groq`, `openai`, or `gemini`                                       |
| `LLM_MODEL`                                                                 | Model identifier (e.g. `openai/gpt-oss-120b`, `llama-3.3-70b-versatile`, `gpt-4o-mini`) |
| `GROQ_API_KEY` / `GROQ_API_KEY_1..N` / `GROQ_API_KEYS`                      | Single or rotating pool of Groq API keys                                                |
| `LLM_API_KEY` / `LLM_BASE_URL`                                              | OpenAI-compatible LLM endpoint credentials                                              |
| `GEMINI_API_KEY` / `GEMINI_MODEL`                                           | Optional Gemini fallback provider                                                       |
| `OPENALEX_API_KEY` / `OPENALEX_MAILTO`                                      | OpenAlex polite-pool / API key for higher limits                                        |
| `DATAGOV_API_KEY`                                                           | Data.gov v4 API key (defaults to `DEMO_KEY`)                                            |
| `HF_TOKEN`                                                                  | Optional Hugging Face token for higher Hub rate limits                                  |
| `KAGGLE_USERNAME` / `KAGGLE_KEY`                                            | Optional Kaggle credentials (skipped cleanly if unset)                                  |
| `CACHE_TTL_SECONDS` / `RATE_LIMIT_PER_MINUTE` / `LLM_RATE_LIMIT_PER_MINUTE` | Server cache TTL and rate-limit tuning                                                  |

---

## Deployment on Vercel

```bash
vercel link
vercel deploy --prod
```

Configure production environment variables via `vercel env add` or the Vercel Dashboard. All API routes (`/api/*`) and SEO endpoints (`/sitemap.xml`, `/feed.xml`, `/robots.txt`, `/llms.txt`, `/opensearch.xml`) route through `api/index.ts`, while the built React PWA serves from `client/dist`.
