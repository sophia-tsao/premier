# Testing

All test layers run in GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Layers

| Layer | Tool | Location | What it covers |
|-------|------|----------|----------------|
| Backend API | `node:test` + supertest | `server/test/` | Sign-in, session tokens, who may see which Drive links, admin-only user management, validation |
| Frontend unit | Jest | `src/api/*.test.js` | API client: token storage, headers, error handling |
| Frontend integration | Jest + React Testing Library | `src/pages/*.test.jsx`, `src/routes/*.test.jsx` | Login, SubjectDrive, UsersPage, route guard (API client mocked) |
| E2E | Playwright | `e2e/*.spec.js` | Real browser against a production build; the backend is mocked with `page.route` (see `e2e/mock-api.js`) |

The backend tests are where permissions are actually verified. Frontend tests
only check what the UI shows.

## Running locally

```bash
# Backend (in-memory Postgres via pg-mem, no setup needed)
cd server && npm test

# Backend against a real Postgres. WARNING: wipes that database's public schema.
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/premier_test npm test

# Frontend unit + integration (repo root)
npm run test:ci

# E2E (builds the app, serves it on :3000, runs Playwright)
npx playwright install chromium   # first time only
npm run test:e2e
```

## Notes

- **pg-mem vs. real Postgres.** pg-mem is fast and needs no setup, but it only
  emulates Postgres. CI runs the backend tests against a real `postgres:16`
  service container as well.
- **`src/App.test.js`** is the stale Create React App boilerplate test and is
  excluded via `--testPathIgnorePatterns` in the `test:ci` script.
- **Google is never called in tests.** Backend tests inject a fake token
  verifier; frontend tests mock the Google button.
