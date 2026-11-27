# Datagram

**An Instagram-style, mobile-first web app and AI Dataset Toolkit for discovering, previewing, comparing, loading, and citing real public datasets — with zero hardcoded or mock data.**

**Live App:** [https://datagram-steel.vercel.app](https://datagram-steel.vercel.app)

---

## Screenshots

### Home Feed & 14 Domain Stories (Dark Mode)

![Datagram Home Feed](docs/screenshots/home-feed.png)

### Light Theme & Responsive Discovery Layout

![Datagram Light Theme](docs/screenshots/home-light.png)

### Auto-Advancing Domain Story Viewer

![Datagram Domain Story Viewer](docs/screenshots/story-viewer.png)

### AI Dataset Finder Chatbot (`/assistant` + Global `AI Finder` Drawer)

![Datagram AI Dataset Finder](docs/screenshots/ai-finder.png)

### Relevance-Ranked Cross-Repository Search & Faceted Filters

![Datagram Smart Search](docs/screenshots/smart-search.png)

### Cross-Repository Explore Showcase

![Datagram Explore](docs/screenshots/explore.png)

### Live Data Preview, Split Explorer & Column Schema

![Datagram Live Preview](docs/screenshots/live-preview.png)

### 1-Tap AI Dataset Breakdown (ELI5 / Practitioner / Researcher + Listen TTS)

![Datagram AI Dataset Breakdown](docs/screenshots/ai-summary.png)

### 1-Tap Code Loader (HF Datasets, Pandas, Polars, PyTorch, DuckDB SQL, curl / CLI)

![Datagram Code Loader](docs/screenshots/code-loader.png)

### Ask This Dataset — Streaming Multi-Turn AI Chat (GFM Markdown & Tables)

![Datagram Ask AI Chat](docs/screenshots/ask-ai.png)

### 9-Format Dataset Citations & In-Text Export

![Datagram 9-Format Citations](docs/screenshots/citations.png)

### Dataset Comparison & Benchmark Builder (`.docx`, `.md`, `.tex`, `.csv`, Bulk Citations)

![Datagram Comparison Builder](docs/screenshots/compare-builder.png)

### 14 Research Domain & Modality Hubs

![Datagram Domains](docs/screenshots/domains.png)

### Saved Library, Custom Folders, Notes & Tags

![Datagram Saved Library](docs/screenshots/saved-library.png)

### Profile, Exploration History & Daily/Weekly Digest Generator

![Datagram Profile and Digest](docs/screenshots/profile-digest.png)

---

## Features

### 17 Live Public Dataset Repositories (Zero Mock Data)

All datasets are fetched live behind `/api/feed`, normalized into a unified schema with deduplication, cursor pagination, caching (`node-cache`), and graceful per-source fallback:

1. **Hugging Face Hub** (`huggingface.co/api/datasets` + `datasets-server.huggingface.co` for live splits, sizes, column schemas, and first-row previews)
2. **Kaggle** (`kaggle.com/api/v1/datasets/...` — community ML benchmarks with full READMEs and live file manifests)
3. **OpenML** (`openml.org/api/v1/json/data/...` — tabular ML benchmarks with exact row, feature, and class counts)
4. **UCI Machine Learning Repository** (`archive.ics.uci.edu/api/dataset` — classic & modern ML benchmarks with variable schemas and CSV downloads)
5. **Zenodo** (`zenodo.org/api/records?type=dataset` — CERN scientific datasets with DOIs, checksums, and file manifests)
6. **Harvard Dataverse** (`dataverse.harvard.edu/api/search?type=dataset` — academic, medical, policy, and economics datasets with DOIs)
7. **Figshare** (`api.figshare.com/v2/articles/search` — multidisciplinary open research datasets)
8. **Dryad** (`datadryad.org/api/v2/search` — curated CC0 biology, ecology, and clinical science datasets)
9. **DataCite Commons** (`api.datacite.org/dois?resource-type-id=dataset` — global DOI-registered research datasets across universities, GBIF, and PANGAEA)
10. **OpenAlex Datasets** (`api.openalex.org/works?filter=type:dataset` — citation-indexed scholarly research datasets)
11. **OSF (Open Science Framework)** (`api.osf.io/v2/nodes/?filter[category]=data` — psychology, clinical, and reproducible open-science data)
12. **OpenNeuro** (`openneuro.org/crn/graphql` — open BIDS neuroimaging datasets: MRI, fMRI, EEG, MEG, PET)
13. **NASA Earthdata CMR** (`cmr.earthdata.nasa.gov/search/collections.json` — satellite imagery, Earth observation, and climate reanalysis)
14. **Data.gov** (`api.gsa.gov/technology/datagov/v4/search` — US federal, state, and municipal open government datasets)
15. **European Data Portal** (`data.europa.eu/api/hub/search/search` — 1.8M+ official European open datasets)
16. **HDX (Humanitarian Data Exchange)** (`data.humdata.org/api/3/action/package_search` — UN OCHA global health, climate, South Asia & crisis datasets)
17. **Open Canada** (`open.canada.ca/data/api/3/action/package_search` — Government of Canada open datasets)

### Instagram-Style Discovery & Mobile-First PWA

- **Responsive 3-Column Layout**: Desktop left navigation rail (`Datagram`, Home, Explore, Search, AI Finder, Compare, Saved, Domains, Profile, Theme toggle), centered `~470px` virtualized feed (`react-virtuoso`), and right rail with live **Trending Datasets** + **Suggested Domains**; mobile top bar, bottom tabs, safe-area padding, 16px inputs, pull-to-refresh, and persistent light/dark themes.
- **14 Domain / Modality Stories**: Gradient-ring stories (`LLM & NLP`, `Computer Vision`, `Video & 3D`, `Audio & Speech`, `Tabular ML`, `Medical & Bio`, `Multimodal`, `Code`, `Robotics`, `Time Series`, `Finance`, `Climate & Geo`, `RL`, `Social & Policy`) with an auto-advancing Story Viewer and 1-tap feed filtering.
- **Visual Dataset Cards**: Domain-themed specimen covers with live badges (`Rows / Size`, `Modality`, `License`, `Commercial OK`, `Live Preview`, `Downloads / Citations`) and 1-tap **AI Summary**, **Preview**, **Code**, **Cite**, **Like**, **Compare**, and **Save** actions.
- **5 Feed Tabs**: `For You`, `Trending`, `Most Downloaded`, `Latest`, and `Following`.

### Smart Multi-Word Search & Advanced Filters (`/search`, `/source/:source`, `/domain/:slug`)

- **Anchor-Aware Relevance Ranking**: Separates distinctive anchor terms from generic modifiers, runs anchor-assisted queries across strict upstream APIs, filters irrelevant distractors, and ranks exact + multi-term matches first.
- **Sorting**: `Top` (relevance), `Most Downloaded`, `Most Cited / Liked`, `Latest`.
- **Filters**: Repository, Domain, Modality (`Text`, `Image`, `Video`, `Audio`, `Tabular`, `Multimodal`, `Graph`), Task (`Classification`, `QA`, `Generation`, `Detection`, `Translation`, `Forecasting`, etc.), License (`Commercial-friendly`, `MIT`, `Apache-2.0`, `CC-BY`, `CC0`), Size bracket (`<10MB`, `10MB–1GB`, `1GB–100GB`, `100GB+`), Row range, Language, Has Live Preview, and Year range.

### AI Dataset Toolkit (Cards, `/assistant`, `/dataset/:id` & `/compare`)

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
