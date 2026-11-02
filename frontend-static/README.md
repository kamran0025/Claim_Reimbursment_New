# Expense Claims — static frontend

A copy of `../frontend` that makes **no API calls**. Every screen runs on static
data held in memory, so you can build the backend from scratch and use this UI
as the reference for what each endpoint must return.

```bash
npm install
npm run dev     # http://localhost:5173 — no backend or .env needed
```

Log in with any seeded user (password `password123`) from the picker.

## How it works

- `src/services/api/mockData.ts` — the static seed (same users, categories and
  claims as `backend/prisma/seed.ts`, plus one claim waiting on Finance).
- `src/services/api/db.ts` — the in-memory store, the "session" (user id in
  sessionStorage), scoping rules and audit helpers.
- `src/services/api/*Service.ts` — same exported functions, params and return
  shapes as the real-API frontend, but implemented with array operations.

Changes (new claims, approvals, uploads…) live only in memory and reset on a
full page reload.

## Connecting your own backend later

Only the files in `src/services/api/` need to change: swap each function body
for a `fetch` call that returns the same shape. Nothing in `pages/`,
`features/` or hooks depends on where the data comes from. `../frontend`'s
`httpClient.ts` shows one way to do it.
