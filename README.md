# Client Portal demo

Interactive workflow demo for the **Client Portals** service by [Pixel AI Solutions](https://pixelaisolutions.com).
It is linked from the Services page next to the overview video.

## What it shows

A branded portal for a fictional agency (Brightside Studio) and two fictional clients. You can view it as either client or as the team.

- **Project stages** with a visible tracker, in the agency's own stage names
- **Approvals**: approve, or request changes with a note; the team can send a revised version, which replaces the old item
- **Documents** with file checks (only listed file types are accepted)
- **Messages** in one thread per project
- **Invoices** with a sample payment and receipt (nothing is charged)
- **Activity trail and notifications** for every action, going to the other side only
- **Permissions**: a client can only reach their own workspace; internal notes and the audit trail never reach a client; only the client can approve or pay, only the team can advance a stage, add notes or send items for approval
- **Brand colour** switcher, to show the portal in the client's own brand

Five guided walk-throughs play real actions through the same rules as a click, including a blocked access attempt.

## What it is not

Fixed rules on invented data. There is no server, login, database, payment provider or file storage. Nothing leaves the browser.
A live portal uses the client's real accounts, stages, terminology and brand.

## Run it

```sh
npm test        # engine tests (Node 20+)
npm start       # http://127.0.0.1:5180  (set PORT to change)
```

No dependencies and no build step. The site is the `public/` folder; `vercel.json` tells Vercel to serve it as plain static files.

## Files

| File | Purpose |
| --- | --- |
| `public/engine.js` | Access rules, approvals, payments, notifications, activity log, guided walk-throughs |
| `public/app.js` | Builds the page with safe DOM calls (typed text is never inserted as HTML) |
| `public/index.html`, `public/styles.css` | The page, in the Pixel AI Solutions style |
| `tests/engine.test.mjs` | Checks permissions, isolation between clients, approvals, payments, file checks and every walk-through |
| `scripts/dev-server.mjs` | Local preview server only |

## AI setup

Providers are tried in this order: Claude on AWS Bedrock, then OpenRouter, then Google Gemini. With none configured, the demo runs on its built-in rules.

Set these in Vercel (Project, Settings, Environment Variables), or in a git-ignored `.env.local` for `node scripts/dev-server.mjs` (run `npm install` first):

- `AWS_BEARER_TOKEN_BEDROCK` (a Bedrock API key), or `BEDROCK_AWS_ACCESS_KEY_ID` and `BEDROCK_AWS_SECRET_ACCESS_KEY` (Vercel reserves the plain `AWS_` names)
- optional: `BEDROCK_REGION` (default `us-east-1`), `BEDROCK_MODEL_ID` (default `global.anthropic.claude-opus-5-6`), `BEDROCK_EFFORT` (default `low`)
- `OPENROUTER_API_KEY` (optional `OPENROUTER_MODEL`)
- `GEMINI_API_KEY` (optional `GEMINI_MODEL`)

In the AWS console, enable access to the model. Claude Opus 5.6 also needs Bedrock data retention turned on (30 days); if you need zero retention, set `BEDROCK_MODEL_ID=global.anthropic.claude-opus-5-5`.

`AI_MOCK=1` runs with canned AI answers for testing. Redeploy after changing variables.

