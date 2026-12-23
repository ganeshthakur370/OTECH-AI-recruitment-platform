# OTech — AI-Assisted Recruitment Workspace

![React 18](https://img.shields.io/badge/React%2018-149ECA?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Node.js 26+](https://img.shields.io/badge/Node.js%2026+-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white) ![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white) ![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white) ![Gemini](https://img.shields.io/badge/Gemini-8E75B2?style=flat-square&logo=googlegemini&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

**[Features](#what-otech-can-do)** · **[Tech stack](#technology-stack)** · **[Architecture](#architecture)** · **[Getting started](#getting-started-locally)** · **[Docker](#docker-compose)** · **[API](#api-and-health-endpoints)** · **[Deployment](#deployment)** · **[Security](#security-and-responsible-use)**

---

OTech is a recruitment management platform designed to help recruiters organise hiring work in one place. It brings job management, resume intake, candidate review, AI-assisted evaluation, interview coordination, job-posting content generation and recruitment analytics into a single workspace.

> [!NOTE]
> **Project status:** OTech is an actively developed application. AI-generated evaluations and recommendations are decision-support tools; recruiters should review candidate evidence and make the final hiring decisions.

## The problem OTech addresses

Recruitment involves more than publishing a vacancy. For every open role, HR teams may need to review a large number of applications, extract relevant information from different resume formats, compare applicants against job requirements, keep candidate stages up to date, coordinate interviews and monitor the hiring pipeline. These tasks can become difficult to manage when information is spread across files, spreadsheets, messages and separate tools.

OTech is built to reduce that operational overhead by providing a shared recruiter workspace. It helps organise candidate information, makes resume-to-job matching easier to review, supports interview planning and gives recruiters a consolidated view of recruitment activity.

## What OTech can do

### 1. Recruiter workspace and account

- Recruiter registration and login.
- Authenticated workspace with recruiter profile and settings.
- Dashboard view of recruitment activity.
- Notifications and saved recruiter conversations.

### 2. Job management

- Create, view, update and delete job records.
- Maintain job details such as title, description, department, location, employment type, experience range and salary range.
- Define job requirements, including required and preferred skills, experience, education, responsibilities and certifications.
- Track job status, including active, draft, paused and closed.

### 3. Resume intake and processing

- Upload resumes in batches.
- Extract resume text and parse candidate information.
- Process uploaded files through a background queue and track file/batch processing status.
- Review parsed resume information and extracted skills.
- Retry failed files, inspect/download a resume and remove a resume from the workspace.
- Apply upload and archive-processing limits configured by the application.

The parser includes support for PDF and DOCX processing. Actual extraction quality depends on the document structure and text available in the file; scanned or unusually formatted documents may need manual review.

### 4. Candidate management

- Maintain candidate profiles and their associated resumes, skills and job association.
- Search, filter and review candidates.
- View candidate details and other job matches.
- Save candidates for later review.
- Move candidates through the hiring stages: Applied, Under Review, Shortlisted, Interview Scheduled, Interview Completed, Final Review, Selected and Rejected.
- Perform bulk stage updates, compare candidates and add recruiter notes.
- Keep a history of candidate stage changes.

### 5. AI-assisted resume evaluation

- Evaluate candidates against a job's requirements.
- Produce a score using configured evaluation dimensions such as required skills, preferred skills, experience, projects and education.
- Show matched requirements, requirements that are not evidenced and points to verify during an interview.
- Store evaluation evidence and recruiter notes for review.
- Support candidate comparison and recruitment-focused insights.

> [!IMPORTANT]
> Scores are intended to support consistent review, not to make autonomous hiring decisions. Recruiters should inspect the underlying evidence and consider context that may not be represented in a resume.

### 6. AI Recruiter assistant

- Chat with an AI assistant in the recruiter workspace.
- Ask recruitment-related questions and request help with workspace tasks.
- Use supported assistant actions for job and candidate workflows, interview-related tasks and recruitment insights.
- Review and confirm supported actions when confirmation is requested.
- View previous conversations and use voice-note transcription through the audio transcription endpoint.

The assistant uses the configured Google Gemini model. Its available actions are limited to the tools and data implemented in this application; it is not a general-purpose replacement for recruiter approval or verification.

### 7. Interview management

- Create, view, update and delete interview records.
- Associate interviews with candidates and, where applicable, jobs.
- Set interview type (screening, technical, HR, managerial or panel), date/time, duration, interviewer and location/details.
- Track interview status: scheduled, completed, cancelled or no-show.
- Generate interview questions for a candidate/job context.

> [!IMPORTANT]
> An interview should be treated as scheduled only when the saved interview record is visible in the workspace. AI suggestions or conversational statements alone are not proof of persistence.

### 8. Job-posting content

- Generate job-posting content from job information.
- View generated postings and the platforms exposed by the application's platform list.

> [!NOTE]
> This feature generates and manages posting content inside OTech. Do not assume that it automatically publishes vacancies to external job boards; external publishing is only available if a corresponding integration is implemented and configured.

### 9. Analytics and notifications

- View recruitment analytics and job-level insights.
- Access AI-related analytics exposed by the API.
- Receive workspace notifications for supported events such as activity, stage changes, interviews, AI events and batch progress.
- Receive real-time updates through the Socket.IO connection where implemented.

## Application areas

| Workspace area      | Purpose                                                   |
| ------------------- | --------------------------------------------------------- |
| Dashboard           | Recruitment overview                                      |
| AI Recruiter        | Conversational recruitment assistant                      |
| Jobs                | Create and manage vacancies and requirements              |
| Candidates          | Review profiles, compare applicants and manage stages     |
| Resume Intelligence | Upload and process resume batches                         |
| Interviews          | Coordinate and track interviews                           |
| Job Publishing      | Generate job-posting content and view available platforms |
| Analytics           | Recruitment and job insights                              |
| Notifications       | Workspace alerts                                          |
| Profile / Settings  | Recruiter account and preferences                         |

## Technology stack

| Layer                   | Technologies                                                                    |
| ----------------------- | ------------------------------------------------------------------------------- |
| Frontend                | React 18, TypeScript, Vite, React Router, TanStack Query, Zustand, Tailwind CSS |
| Backend                 | Node.js 26+, TypeScript, Express                                                |
| Database                | PostgreSQL                                                                      |
| ORM and migrations      | Prisma                                                                          |
| AI                      | Google Gemini through `@google/genai`                                           |
| Real-time               | Socket.IO                                                                       |
| Resume processing       | PDF.js, Mammoth (DOCX), JSZip                                                   |
| Validation and security | Zod, Helmet, CORS, rate limiting, cookie handling, JWT, bcryptjs                |
| Testing                 | Vitest, Supertest (API integration tests)                                       |
| Deployment support      | Docker, Docker Compose, Render Blueprint, Vercel configuration, GitHub Actions  |

## Architecture

```mermaid
flowchart TD
    B[Browser] --> W["React + Vite frontend<br/>(apps/web)"]
    W -->|HTTP API / Socket.IO| A["Express API<br/>(apps/api)"]
    A --> P[(PostgreSQL)]
    A --> G[Gemini API]
    A --> R["Resume worker<br/>(PDF / DOCX)"]
```

The repository is an npm-workspaces monorepo. The frontend and API are separate applications under `apps/`, while shared installation, scripts and deployment configuration live at the repository root.

## Requirements

- Node.js **26 or newer** (the root package declares `>=26.0.0`).
- npm (use the version bundled with or recommended for your Node.js installation).
- PostgreSQL 16 or a compatible PostgreSQL database.
- A Google Gemini API key for AI-powered features.
- Docker and Docker Compose are optional for container-based local development.

## Getting started locally

### 1. Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd <YOUR_REPOSITORY_DIRECTORY>
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure environment variables

Copy the example environment file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Update `.env` with your local PostgreSQL connection string and secrets. At minimum, configure:

```dotenv
DATABASE_URL=postgresql://otech:YOUR_DB_PASSWORD@localhost:5432/otech?schema=public
JWT_ACCESS_SECRET=replace-with-a-long-random-secret
JWT_REFRESH_SECRET=replace-with-a-different-long-random-secret
GEMINI_API_KEY=your_gemini_api_key
CORS_ORIGIN=http://localhost:5173
VITE_API_BASE_URL=
```

> [!WARNING]
> Use different, strong values for the JWT secrets. Never commit `.env` or production credentials. The remaining options and their defaults are documented in `.env.example`.

### 4. Create the database and apply migrations

Create a PostgreSQL database named `otech` (or update `DATABASE_URL` to match your database), then run:

```bash
npm run db:generate
npm run db:migrate
```

To load the project's seed data, run:

```bash
npm run db:seed
```

Only run the seed command when you want the data defined by the repository's Prisma seed script.

### 5. Start the application

Start both frontend and API in development mode:

```bash
npm run dev
```

Or start them separately in two terminals:

```bash
npm run dev:api
```

```bash
npm run dev:web
```

The Vite development server is normally available at `http://localhost:5173`; the API listens on the configured `PORT` (default `4000`). The frontend development configuration proxies `/api` to the local API when `VITE_API_BASE_URL` is empty.

## Useful commands

Run these from the repository root:

| Command                    | Description                               |
| -------------------------- | ----------------------------------------- |
| `npm ci`                   | Install locked workspace dependencies     |
| `npm run dev`              | Start frontend and API together           |
| `npm run dev:web`          | Start the Vite frontend                   |
| `npm run dev:api`          | Start the Express API                     |
| `npm run build`            | Build all workspaces                      |
| `npm run build:web`        | Build the frontend                        |
| `npm run build:api`        | Build the API                             |
| `npm run lint`             | Run workspace ESLint checks               |
| `npm run typecheck`        | Run TypeScript checks                     |
| `npm test`                 | Run workspace tests                       |
| `npm run test:integration` | Run API integration tests                 |
| `npm run format`           | Format supported source/config files      |
| `npm run format:check`     | Check formatting without modifying files  |
| `npm run db:generate`      | Generate Prisma Client                    |
| `npm run db:migrate`       | Run development migrations                |
| `npm run db:deploy`        | Apply committed migrations for deployment |
| `npm run db:seed`          | Run the Prisma seed script                |

## Docker Compose

The repository includes a `docker-compose.yml` for running PostgreSQL, the API and the web frontend as containers.

1. Configure the required values in `.env`, especially `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.
2. Start the stack:

```bash
docker compose up --build -d
```

3. Open the frontend at `http://localhost:8080` (the default host binding is `127.0.0.1:8080`).
4. View service logs or stop the stack:

```bash
docker compose logs -f

docker compose down
```

> [!CAUTION]
> The Compose configuration uses named volumes for PostgreSQL data and uploaded files. `docker compose down -v` also deletes those volumes, so do not use it if you need to retain local database or upload data.

## API and health endpoints

The API is versioned under `/api/v1`. The implemented route groups include:

| Route group             | Responsibility                                                    |
| ----------------------- | ----------------------------------------------------------------- |
| `/api/v1/auth`          | Registration, login and session/token operations                  |
| `/api/v1/profile`       | Recruiter profile                                                 |
| `/api/v1/jobs`          | Job and job-requirement management                                |
| `/api/v1/candidates`    | Candidate records, comparison, stages and notes                   |
| `/api/v1/resumes`       | Resume upload, processing and file access                         |
| `/api/v1/evaluations`   | Candidate evaluation records                                      |
| `/api/v1/interviews`    | Interview records and question generation                         |
| `/api/v1/ai`            | AI chat, voice transcription, assistant actions and conversations |
| `/api/v1/analytics`     | Recruitment analytics                                             |
| `/api/v1/notifications` | Workspace notifications                                           |
| `/api/v1/postings`      | Job-posting content and platform information                      |

Health checks:

- `GET /healthz` — confirms that the API process responds.
- `GET /readyz` — checks API readiness and database connectivity.

## Deployment

Deployment configuration is included for a Vercel-hosted frontend and a Render-hosted API/database, as well as Docker-based deployment. Review `render.yaml`, `vercel.json`, the Dockerfiles and the GitHub Actions workflow under `.github/workflows/` before deploying.

Typical deployment configuration includes:

- A PostgreSQL database and a reachable `DATABASE_URL`.
- `VITE_API_BASE_URL` pointing to the deployed API when building the frontend.
- `CORS_ORIGIN` set to the exact deployed frontend origin.
- Strong `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values.
- `GEMINI_API_KEY` for Gemini-powered features.
- Persistent storage for uploaded resumes and profile files if those files must survive container restarts or redeployments.

> [!IMPORTANT]
> Review the resource plans in `render.yaml` before creating a Render Blueprint. The committed file may provision paid resources and a persistent disk. Free-tier availability, sleep behaviour, storage and pricing are provider-controlled and can change. A free/ephemeral deployment is not a suitable place to store important candidate documents without durable storage and backups.

Also configure the GitHub Actions secrets required by the deployment workflow before expecting its deployment job to run. See the workflow file for the exact secret names and conditions.

## Security and responsible use

- Keep API keys, database credentials and JWT secrets out of source control.
- Use HTTPS and correct production CORS origins in deployed environments.
- Restrict access to candidate resumes and personal information.
- Apply appropriate retention and deletion policies for applicant data.
- Review AI-generated scores, extracted information, interview questions and posting content before acting on them.
- Do not use resume scores as the sole basis for hiring decisions.

## Repository structure

```text
.
├── apps/
│   ├── api/
│   │   ├── prisma/          # Prisma schema, migrations and seed
│   │   └── src/
│   │       ├── modules/     # Auth, jobs, candidates, resumes, AI, etc.
│   │       ├── middleware/  # Authentication, validation and errors
│   │       ├── sockets/     # Socket.IO setup
│   │       └── index.ts     # API entry point
│   └── web/
│       └── src/
│           ├── components/  # Shared UI and layout components
│           ├── lib/         # API client, auth and utilities
│           └── pages/       # Workspace screens
├── scripts/                 # Local deployment/helper scripts
├── .github/workflows/       # CI/CD workflow
├── docker-compose.yml
├── render.yaml
├── vercel.json
├── package.json             # npm workspaces and root scripts
└── .env.example
```

## Contributing

1. Create a feature branch.
2. Keep changes scoped to the relevant frontend or API module.
3. Add or update tests for changed behaviour.
4. Run formatting checks, linting, type checking, tests and builds before opening a pull request.
5. Never commit secrets, real candidate resumes or personal applicant data.

## License

No license is specified in this repository. Unless a license is added, the project should not be assumed to grant permission for reuse, redistribution or modification by others.
