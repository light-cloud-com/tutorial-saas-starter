# Start a SaaS on Light Cloud

The app for the **Start a SaaS on Light Cloud** tutorial series. It's a complete SaaS on Next.js 16 and PostgreSQL. By the end of the series it runs on its own domain, sends real emails, takes payments with Stripe, has a password-protected staging site and gets a preview for every pull request.

The code is the [Next.js SaaS Starter Kit](https://github.com/light-cloud-dev/nextjs-saas-starter) (MIT), with this README and two links pointing at the series. It uses Next.js 16, React 19, TypeScript, Better Auth, Drizzle ORM, Tailwind CSS and shadcn/ui.

```mermaid
flowchart LR
  browser[Browser] --> app[Next.js app]
  app --> db[(PostgreSQL)]
  app --> resend[Resend: sign-up and reset emails]
  app --> stripe[Stripe: checkout and customer portal]
  stripe -- webhook --> app
```

## What's in it

- **Accounts**: email and password sign-up, sign-in and password reset, plus email verification once Resend is set up.
- **Teams**: workspaces with owner, admin and member roles, and invitations by email or link.
- **Onboarding**: a short stepper after the first sign-up.
- **Billing**: Stripe Checkout, the Stripe customer portal and a webhook that keeps each workspace's plan in sync. Plans and limits live in `src/lib/plans.ts`.
- **Admin panel** at `/admin`. The first account to sign up is the admin.
- **REST API** with per-workspace API keys, at `/api/v1/projects`.
- **Operations**: database migrations run on every start, and `GET /api/health` reports the app and the database.

## Run it on your laptop

You need Node.js 22.12 or newer and Docker for a local PostgreSQL.

```bash
git clone https://github.com/light-cloud-com/tutorial-saas-starter.git
cd tutorial-saas-starter
docker run -d --name saas-db -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:17
cp .env.example .env.local
npm install
npm run dev
```

Before `npm run dev`, set `AUTH_SECRET` in `.env.local` to a long random string. `openssl rand -hex 32` prints one.

Open <http://localhost:3000> and sign up. Until you set `RESEND_API_KEY`, emails are printed in the terminal instead of being sent.

## Environment variables

| Name | Needed from | What it does |
| --- | --- | --- |
| `DATABASE_URL` | Part 1 | PostgreSQL connection URL |
| `AUTH_SECRET` | Part 1 | Signs sessions and email tokens. Any long random string |
| `APP_NAME` | Part 1 | Product name in the header, page titles and emails |
| `RESEND_API_KEY`, `EMAIL_FROM` | Part 2 | Send emails through Resend and turn on email verification |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_BUSINESS` | Part 3 | Turn on billing. All four are needed |
| `APP_URL` | Part 4 | The public URL, once the app has its own domain |
| `LC_AI_URL`, `LC_AI_KEY` | AI help chat | Turn on the Help chat, answered by a Light Cloud AI agent. Both are on the agent's Connect tab |
| `ADMIN_EMAILS` | Optional | More admin accounts, comma-separated |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | GitHub and Google sign-in |

None of these reach the browser.

## Tutorials

1. [Deploy your app and database](https://blog.light-cloud.com/tutorials/start-a-saas-part-1-deploy)

AI agents on Light Cloud (tags `ai-part-N`):

1. [How to deploy an AI agent: from console to live URL](https://blog.light-cloud.com/tutorials/deploy-an-ai-agent): the Help chat (`src/lib/help.ts`, `src/app/api/help/route.ts`, `src/components/help-chat.tsx`) and the agent's help page (`docs/support/rota-planner-help.md`)
2. [Add an AI chatbot to your Next.js app](https://blog.light-cloud.com/tutorials/add-ai-chatbot-nextjs): the same chat for visitors of the public pages (`src/app/api/ask/route.ts`, `floating` in `help-chat.tsx`)
3. [Stream LLM responses with Server-Sent Events](https://blog.light-cloud.com/tutorials/stream-llm-responses): answers appear word by word (`streamAgent` in `src/lib/help.ts`)
4. [Run an AI agent on a schedule](https://blog.light-cloud.com/tutorials/schedule-an-ai-agent): an hourly digest for the team (`src/app/run/route.ts`, needs `LC_SCHEDULE_SECRET`, which Light Cloud sets)
5. [LLM function calling](https://blog.light-cloud.com/tutorials/llm-function-calling): the help agent looks up the customer's plan and limits (`src/lib/help-tools.ts`, `askWithTools` in `src/lib/help.ts`)
6. [Give your AI chatbot memory with PostgreSQL](https://blog.light-cloud.com/tutorials/ai-chatbot-memory-postgres): the conversation is saved per customer (`help_message` table, `drizzle/0001_help_messages.sql`, `src/lib/help-history.ts`)
7. [Use the OpenAI SDK with Gemini](https://blog.light-cloud.com/tutorials/openai-sdk-with-gemini): the agent calls go through the `openai` package with Light Cloud's address (`src/lib/help.ts`)

## Licence

MIT, see [LICENSE](LICENSE).
