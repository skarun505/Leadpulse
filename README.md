# LeadPulse — Multi-bank Lead Analytics

> Replaces manual LeadSquared CSV + Excel pivot workflow with a real-time funnel analytics dashboard.

## Tech Stack
- **Frontend**: React + Vite + Tailwind CSS v4 (TypeScript)
- **Backend**: Node.js + Express
- **Database**: Supabase (PostgreSQL + Auth + Row Level Security)
- **AI**: Google Gemini 2.0 Flash (column mapping, health scoring, NL queries, daily digest)

---

## Quick Start

### 1. Set up Supabase
1. Create a project at [supabase.com](https://supabase.com)
2. Run the full contents of `schema.sql` in the **Supabase SQL Editor**
3. Copy your project URL, anon key, and service role key

### 2. Configure environment variables

```bash
# Frontend (root/.env)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key

# Backend (server/.env)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
GEMINI_API_KEY=your-gemini-api-key
PORT=5000
```

### 3. Install dependencies

```bash
# Frontend
npm install

# Backend
cd server && npm install
```

### 4. Run both servers

```bash
# Terminal 1 — Express backend
cd server && npm run dev

# Terminal 2 — Vite frontend
npm run dev
```

Frontend: http://localhost:5173  
Backend: http://localhost:5000

---

## Features

| Phase | Feature | Status |
|-------|---------|--------|
| Phase 1 | CSV Upload + Gemini Column Mapping | ✅ |
| Phase 2 | Stage Flow Funnel Dashboard | ✅ |
| Phase 3 | Bottleneck / Drop-off Report | ✅ |
| Enhancement 1 | AI Health Score (Gemini) | ✅ |
| Enhancement 2 | Natural Language Query | ✅ |
| Enhancement 3 | Duplicate Lead Detection | ✅ |
| Enhancement 4 | Follow-up Scheduler (API) | ✅ |
| Enhancement 6 | Target & Quota Tracking (API) | ✅ |
| Phase 4 | Daily Digest (cron + email) | 🔜 Next |
| Phase 5 | LeadSquared Live API Sync | 🔜 Future |
| Phase 6 | Supabase Auth + RLS | 🔜 Future |
| Enhancement 7 | Mobile PWA | 🔜 Future |
| Enhancement 5 | Geographic Heatmap | 🔜 Future |

---

## Project Structure

```
LeadPulse/
├── src/                     # React frontend
│   ├── components/
│   │   ├── App.tsx          # Main app + tab navigation
│   │   ├── BankFilter.tsx   # Bank selector dropdown
│   │   ├── BottleneckReport.tsx
│   │   ├── CsvUploader.tsx  # Drag-drop + Gemini mapping wizard
│   │   ├── LeadTable.tsx    # Sortable, paginated lead table
│   │   ├── NLQuery.tsx      # Ask the Data (NL → SQL via Gemini)
│   │   ├── PriorityLeads.tsx
│   │   └── StageFunnel.tsx  # Stage cards funnel
│   ├── supabaseClient.ts    # Frontend Supabase (anon key)
│   └── index.css            # Global styles + Tailwind
├── server/                  # Express backend
│   ├── routes/
│   │   ├── upload.js        # POST /api/upload/preview + /confirm
│   │   └── reports.js       # All report, lead, NL query endpoints
│   ├── services/
│   │   ├── mapColumns.js    # Gemini column mapping
│   │   ├── scoreLeads.js    # AI health scoring
│   │   ├── detectDuplicates.js
│   │   └── nlQuery.js       # NL to SQL
│   ├── supabaseClient.js    # Server Supabase (service role)
│   └── index.js             # Express entry point
├── schema.sql               # Run in Supabase SQL Editor
└── Development Guide.md     # Original spec
```
