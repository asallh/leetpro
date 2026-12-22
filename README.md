<div align="center">

<img src="brand/leetpro-mark.svg" alt="LeetPro logo" width="96" height="96" />

# LeetPro

**Know which problems you're about to forget.**

A spaced-repetition ledger for LeetCode and NeetCode practice. A Chrome extension logs every problem you solve; the web app estimates how well you still remember each one and brings it back right before it slips.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Better Auth](https://img.shields.io/badge/Better_Auth-1.x-F0B429)](https://www.better-auth.com)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![pnpm](https://img.shields.io/badge/pnpm-10-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)

</div>

---

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Chrome extension](#chrome-extension)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [API reference](#api-reference)
- [Data model](#data-model)
- [Deployment](#deployment)
- [Design system](#design-system)
- [Contributing](#contributing)

## Features

- **Automatic capture.** The extension detects accepted submissions on `leetcode.com` and `neetcode.io` and opens an in-page overlay to log the attempt: result, confidence (1–5), time, help used, approach, patterns, notes, and the full solution with its language.
- **Spaced-repetition scheduling.** Each attempt reschedules the problem. Intervals grow with confidence (1 → 3 → 7 → 14 days, then doubling up to 180) and reset when you struggle.
- **Recall estimates.** An exponential forgetting curve shows how well you probably still remember every problem, so fading ones stand out before they're due.
- **Curated lists.** Track progress through Blind 75, Grind 75, and NeetCode 150.
- **Today.** What to solve tonight, reviews due this week, progress through Blind 75, Grind 75 and NeetCode 150 with a projected finish date, and your weakest and strongest topics.
- **Calendar.** Upcoming reviews on the day they come due, with a suggested new problem on lighter days for the next two weeks.
- **Problems.** Every logged problem in one table, filterable by status and by topic. The Needs review filter shows everything due or fading.
- **Editable history.** Edit any past attempt; the schedule is recomputed from a snapshot taken before that attempt.
- **Extension popup stats.** See per-problem history right from the toolbar while you're on a problem page.
- **Sign-in options.** Email and password, or Google, GitHub, and Discord OAuth.

## How it works

```mermaid
flowchart LR
    A[Solve on LeetCode / NeetCode] --> B[Extension detects<br/>accepted submission]
    B --> C[Overlay: log result,<br/>confidence, solution]
    C -->|POST /api/attempts| D[(PostgreSQL)]
    D --> E[Scheduler computes<br/>next review date]
    E --> F[Today's plan &<br/>recall estimates]
    F --> A
```

### Scheduling

Implemented in [`src/lib/spaced-repetition.ts`](src/lib/spaced-repetition.ts).

| Confidence | Base interval | Resulting status |
| :--------: | :------------ | :--------------- |
| 1–2 | 1 day (always resets) | `learning` |
| 3 | 3 days | `review` |
| 4 | 7 days, or 2× current interval | `review` |
| 5 | 14 days, or 2× current interval | `review`, then `mastered` once the interval reaches 14+ days |

Intervals cap at **180 days**. Mastered problems still come due as long-interval check-ins: a 4+ keeps them mastered, a 3 or lower demotes them.

### Recall estimate

Implemented in [`src/lib/recall.ts`](src/lib/recall.ts). LeetPro models memory as

$$R(t) = e^{-t/S}$$

where `t` is days since the last attempt and `S` is set so recall falls to **70%** exactly on the scheduled review date. Problems below 70% are marked as fading. The estimate is for display only and does not feed the scheduler.

## Tech stack

| Layer | Tools |
| :---- | :---- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Turbopack), [React 19](https://react.dev) |
| Language | [TypeScript 5](https://www.typescriptlang.org) |
| Styling | [Tailwind CSS 4](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com) on [Base UI](https://base-ui.com), [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css), [Lucide](https://lucide.dev) icons |
| Database | [PostgreSQL 16](https://www.postgresql.org) |
| ORM | [Prisma 7](https://www.prisma.io) with the [`@prisma/adapter-pg`](https://www.prisma.io/docs/orm/overview/databases/postgresql) driver adapter |
| Auth | [Better Auth](https://www.better-auth.com) (email/password, Google, GitHub, Discord) |
| Validation | [Zod 4](https://zod.dev) |
| Dates | [date-fns 4](https://date-fns.org) |
| Extension | Chrome Manifest V3, plain JavaScript (service worker, content scripts, popup) |
| Tooling | [pnpm](https://pnpm.io), [ESLint 9](https://eslint.org), [tsx](https://tsx.is), [Docker Compose](https://docs.docker.com/compose/) |

## Project structure

```text
leetpro/
├── brand/                    # Logo source files (SVG)
├── extension/                # Chrome extension (Manifest V3)
│   ├── background/           # Service worker: auth + API calls
│   ├── content/              # LeetCode / NeetCode detectors, overlay, page bridge
│   ├── icons/                # Toolbar icons (active + grey states)
│   └── popup/                # Toolbar popup UI
├── prisma/
│   ├── migrations/           # SQL migrations
│   ├── schema.prisma         # Data model
│   └── seed.ts               # Seeds Blind 75, Grind 75, NeetCode 150
├── src/
│   ├── app/
│   │   ├── (app)/            # Authenticated pages: dashboard, calendar, problems, problem sets, settings
│   │   ├── (auth)/           # Sign-in / sign-up / password reset
│   │   └── api/              # Route handlers (attempts, problems, stats, study lists, auth)
│   ├── components/           # App components + shadcn/ui primitives in ui/
│   ├── lib/                  # Auth, Prisma client, scheduler, recall model, validation
│   │   └── data/             # Problem lists and topics
│   └── proxy.ts              # Route protection (Next.js 16 proxy)
├── DESIGN.md                 # Design system
├── prisma7.config.ts         # Prisma config (schema, migrations, datasource)
└── docker-compose.yml        # Local PostgreSQL
```

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 20 or later
- [pnpm](https://pnpm.io/installation) 10 (`corepack enable` picks up the pinned version)
- [Docker](https://www.docker.com) for the local database, or any PostgreSQL 16 instance
- Google Chrome or another Chromium browser for the extension

### 1. Clone and install

```bash
git clone git@github.com:asallh/leetpro.git
```

```bash
cd leetpro && pnpm install
```

### 2. Configure the environment

```bash
cp .env.example .env
```

Generate an auth secret and paste it into `BETTER_AUTH_SECRET`:

```bash
openssl rand -base64 32
```

OAuth credentials are optional for local development; email and password sign-in works without them.

### 3. Start PostgreSQL

```bash
docker compose up -d
```

The defaults in `.env.example` match `docker-compose.yml`.

### 4. Set up the database

```bash
pnpm db:migrate
```

```bash
pnpm db:generate
```

```bash
pnpm db:seed
```

The seed loads every problem from Blind 75, Grind 75, and NeetCode 150.

### 5. Run the app

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) and create an account.

## Chrome extension

The extension lives in [`extension/`](extension/). For local development it needs no build step.

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.
3. Pin LeetPro to the toolbar. If you aren't signed in, the popup links to the sign-in page.
4. Solve a problem on LeetCode or NeetCode. When the submission is accepted, the overlay opens so you can log it.

The extension has no sign-in form of its own. It reuses the web app's session cookie, so signing in on the site signs in the extension too. The checked-in [`extension/config.js`](extension/config.js) points at `http://localhost:3000`.

### Building for production

```bash
pnpm extension:build --api-base https://your-domain.com --env prod --version 1.0.1
```

This writes `dist/extension/` (load it unpacked to test) and `dist/leetpro-extension-<version>.zip` (upload it to the Chrome Web Store). The script:

- writes `config.js` with the deployed origin, which the popup links and every API call use
- replaces the `localhost` host permission with `https://your-domain.com/*`, so Chrome sends the session cookie and the requests skip CORS
- refuses non-HTTPS origins, URLs with a path, leftover `localhost` references, and manifest entries that point at missing files

`--env` can also come from `ENV`. Anything but `prod`, including leaving it out, builds a dev extension (unlike the web app, which treats an unset `ENV` as production): it's named **LeetPro (Dev)**, shows a violet DEV pill in the popup, and stamps a DEV band on the toolbar icon. The checked-in `extension/` folder is a dev build too. Build with `--env prod` for the Web Store.

`--api-base` can also come from `LEETPRO_API_BASE`. `--version` is optional and overrides `manifest.json`. Bump it on every Web Store upload.

> [!IMPORTANT]
> Copy the extension's ID into `LEETPRO_EXTENSION_IDS` on the server. The Web Store ID stays the same after the first upload. In production the auth API rejects every `chrome-extension://` origin not on that list. The popup's **Sign out** is a `POST` to `/api/auth/sign-out`, so it fails until the ID is listed.

## Environment variables

| Variable | Required | Description |
| :------- | :------: | :---------- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Yes | Secret used to sign sessions (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | Yes | Public base URL of the app |
| `NEXT_PUBLIC_APP_URL` | Yes | Base URL exposed to the client |
| `LEETPRO_EXTENSION_IDS` | Production | Comma-separated Chrome extension IDs allowed to call the auth API. Development allows any extension when unset |
| `RESEND_API_KEY` / `EMAIL_FROM` | Production | [Resend](https://resend.com) API key and a sender on a domain verified there, for password reset emails. When unset, `pnpm dev` prints the reset link in the server log and production reports reset as unavailable |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | No | Google OAuth |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | No | GitHub OAuth |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | No | Discord OAuth |

OAuth callback URLs follow Better Auth's pattern: `{BETTER_AUTH_URL}/api/auth/callback/{provider}`.

## Scripts

| Command | Description |
| :------ | :---------- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm lint` | Run ESLint |
| `pnpm extension:build --api-base <url>` | Package the extension for a deployed origin into `dist/` |
| `pnpm db:migrate` | Create and apply migrations (development) |
| `pnpm db:generate` | Generate the Prisma client into `src/generated/prisma` |
| `pnpm db:seed` | Seed problem lists |
| `pnpm db:studio` | Open Prisma Studio |

## API reference

Every endpoint except `/api/auth/*` requires an authenticated session.

| Method | Endpoint | Description |
| :----- | :------- | :---------- |
| `GET` | `/api/problems` | List problems with the user's progress. Optional filters: `status` (`new_problem`, `learning`, `review`, `mastered`), `difficulty` (`easy`, `medium`, `hard`), `topic`, `list` |
| `GET` | `/api/problems/stats?slug=` | Attempt history and stats for one problem. Optional `platform` and `title` help match a NeetCode page to its LeetCode problem |
| `POST` | `/api/problems/detect` | Find or create a problem from its slug and platform; used by the extension |
| `GET` | `/api/attempts` | List the user's attempts, newest first. `limit` from 1 to 100, default 20 |
| `POST` | `/api/attempts` | Log an attempt and reschedule the problem |
| `PATCH` | `/api/attempts/:id` | Edit an attempt and recompute its schedule; `null` clears a field |
| `DELETE` | `/api/attempts/:id` | Remove an attempt logged by mistake and replay the schedule without it |
| `GET` | `/api/stats` | Dashboard metrics |
| `GET` | `/api/study-lists` | The user's custom study lists and their preferred list |
| `POST` | `/api/study-lists` | Create a custom study list (up to 20 per user) |
| `PATCH` | `/api/study-lists/:id` | Rename a study list or change its problems |
| `DELETE` | `/api/study-lists/:id` | Delete a study list |
| `PUT` | `/api/study-lists/:id/preferred` | Make a list the preferred one |
| `DELETE` | `/api/study-lists/:id/preferred` | Clear the preferred list |
| `POST` | `/api/study-lists/suggestions` | Suggest problems to add to a list (up to 500 ids in) |
| `GET` | `/api/extension/download` | Zip of the pre-release extension. Only when `ENV` is `dev` or `test`; 404 otherwise |
| `*` | `/api/auth/*` | Better Auth handlers |

Request bodies are validated with Zod schemas in [`src/lib/validations.ts`](src/lib/validations.ts). A malformed body or an unknown filter value gets a `400`. Reads and writes are rate limited per user (120 reads and 30 writes a minute); over the limit returns `429` with `Retry-After`.

## Data model

```mermaid
erDiagram
    User ||--o{ Attempt : logs
    User ||--o{ UserProblem : tracks
    Problem ||--o{ Attempt : has
    Problem ||--o{ UserProblem : has
    User ||--o{ Session : has
    User ||--o{ Account : has

    Problem {
        string slug
        int leetcodeId
        enum difficulty
        string[] topics
        string[] lists
    }
    Attempt {
        enum result
        int confidence
        enum helpUsed
        string solution
        string[] patterns
        int prevInterval
    }
    UserProblem {
        enum status
        datetime nextReviewDate
        int reviewInterval
        int bestConfidence
    }
```

`User`, `Session`, `Account`, and `Verification` are managed by Better Auth. The full schema is in [`prisma/schema.prisma`](prisma/schema.prisma).

## Deployment

LeetPro is a standard Next.js app and runs on any Node host (Vercel, Railway, Fly.io, a container) with a managed PostgreSQL database.

1. Provision PostgreSQL and set `DATABASE_URL`.
2. Set `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL`, `LEETPRO_EXTENSION_IDS`, `RESEND_API_KEY`, and `EMAIL_FROM`.
3. Apply migrations during release:

   ```bash
   pnpm prisma migrate deploy
   ```

4. Build and start:

   ```bash
   pnpm build && pnpm start
   ```

5. Seed once with `pnpm db:seed`.
6. Register each OAuth provider's callback URL against the production domain.
7. Build the extension against the same domain and upload the zip. See [Building for production](#building-for-production).

## Design system

The interface is dark: graphite surfaces, warm ink, and one amber signal, a highlighter behind anything that is fading. Text uses **Mona Sans**, with headlines set slightly wide; the wordmark uses **JetBrains Mono**. Tokens, components, and rules are in [`DESIGN.md`](DESIGN.md); please read it before UI work.

The logo is three ledger entries fading top to bottom, with the amber one due. The source of truth is [`brand/leetpro-mark.svg`](brand/leetpro-mark.svg).

## Contributing

1. Branch from `development`.
2. Keep changes focused, and run `pnpm lint` and `pnpm build` before opening a pull request.
3. If you change the schema, include the migration (`pnpm db:migrate --name <change>`).
4. Open a pull request against `main`.

> [!NOTE]
> This project uses Next.js 16, which has breaking changes from earlier versions (for example, `middleware.ts` is now `proxy.ts`). See [`AGENTS.md`](AGENTS.md).

---

<div align="center">
<sub>Built for people grinding interviews who'd rather not relearn Two Sum every month.</sub>
</div>
