# Graph Studio

Graph Studio is a full-stack platform for generating, editing, animating, and exporting data visualizations powered by OpenRouter models. The project uses a FastAPI backend, a Next.js 14 frontend with Tailwind CSS, and Supabase (via the backend) for authentication, persistence, and session management.

## Project Structure

```
graph-studio/
├── backend/        # FastAPI application
│   ├── app/
│   │   ├── api/
│   │   ├── __init__.py
│   │   └── main.py
│   ├── requirements.txt
│   └── .env.example
├── frontend/       # Next.js app directory project
│   ├── src/
│   ├── package.json
│   ├── next.config.ts
│   └── .env.local.example
└── README.md
```

## Prerequisites

- Python 3.11+
- Node.js 18+
- npm (bundled with Node.js)

## Backend Setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # update with Supabase/OpenRouter credentials
uvicorn app.main:app --reload
```

## Frontend Setup

```bash
cd frontend
npm install
cp .env.local.example .env.local  # update with backend API base URL if different
npm run dev
```

## Next Steps

- Extend backend auth/session flows and FastAPI routes for graph generation.
- Integrate OpenRouter model selection and prompt workflows.
- Build graph editing UI with Plotly React and Framer Motion for animations.
- Add testing, CI workflows, and deployment documentation.
