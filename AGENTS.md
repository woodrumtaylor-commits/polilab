<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## PoliLab project conventions

PoliLab is a browser-based statistics lab for undergraduate political-science research-methods courses.
Read `docs/ARCHITECTURE.md` first. The rules that matter most:

- **Next.js 16, App Router, previous caching model.** `cacheComponents` is off, so pages that read cookies or the
  database are simply dynamic. `cookies()`, `headers()`, `params` and `searchParams` are async: always `await` them.
  Read the bundled docs in `node_modules/next/dist/docs/` before using a Next.js API you have not used in this repo.
- **Contracts are shared.** `src/lib/data/types.ts`, `src/lib/stats/types.ts` and `src/lib/assignments/types.ts`
  are imported everywhere. Add optional fields freely; do not rename or remove fields without updating every consumer.
- **Answer keys are server-only.** Anything under `src/lib/labs`, the `keys` column of assignments, and any
  `AnswerKeys` value must never reach a student's browser unless the assignment's reveal policy allows it.
  Never import `src/lib/labs` or `src/lib/db` from a client component.
- **Statistics run in the browser.** `src/lib/stats`, `src/lib/interpret`, `src/lib/rcode` and `src/lib/data`
  (except `load-node.ts`) are pure TypeScript with no Node or React imports.
- **UI.** Use the primitives in `src/components/ui`. Brand colour is `brand-*` (violet); red and blue are reserved
  for partisan data (`text-dem`, `bg-rep`, ...) and red also for errors. Light theme only. Write for undergraduates:
  plain words, no jargon without a definition.
- **Tests.** `npm test` (Vitest) for logic, `npm run test:e2e` (Playwright) for flows. `npm run typecheck` must pass.
- **A second server.** Give it its own port and database, and use a production build (two `next dev` servers
  cannot share `.next`): `npm run build`, then `DATABASE_URL=file:./.data/x.db npx next start -p 3101`.
- **Hosting.** Vercel builds with `npm run build:hosted` (`vercel.json`). Pages that anyone can open must work
  with no database connected: check `hasUsableDatabase()` before `getDb()` outside signed-in pages. A layout
  cannot stop its page from running.
