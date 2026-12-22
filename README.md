# 📖 Reading Room

Log in with the shared site password, choose a test, read the information, and press **Start test**. Two complete original practice tests in IELTS General Training Reading format are included. They are independent practice material, not official tests.

```text
Log in --> Choose test --> Instructions --> Start test (60 minutes)
                                |
                         Score out of 40
                          /           \
                    History        Reveal + confirm
                       |
                     Retake
```

| Test | Part 1: everyday life | Part 2: work | Part 3: longer article |
| --- | --- | --- | --- |
| General Training Reading — Practice Test 1 | Repair morning, library loans, shuttle | Museum recruitment and deliveries | The quiet value of a public seat |
| General Training Reading — Practice Test 2 | Swimming pool, garden plots, walking group | Nursery induction and dispatch | Every drop tells part of a story |

Each test has **3 sections, 40 questions and 60 minutes**, with multiple choice, matching, true/false/not given, yes/no/not given, completion and short answers. Typed answers include word limits and accepted alternatives. All 80 questions have explanations.

## 🖥️ Practice and history

The computer-test-style player includes split reading/answer panes, highlighting, notes, full screen where supported, Hide, Settings, Help, Part tabs, questions 1–40 and review flags. The timer continues while hidden or away; expired attempts submit on return. Refresh and Resume preserve your work.

Results initially show only the score and right/wrong status, with incorrect questions red. **Reveal answers** requires confirmation before displaying answers and explanations. Retakes are unlimited.

History is saved in this browser’s localStorage, separately for `practice-1` and `practice-2`, using the existing `ielts-mock:history:<id>` key pattern. It includes date, score, best score, changes from the previous and first attempts, and reveal status. Retired test history keys are left untouched. Browser data does not sync across devices; clearing site data removes history. If storage is unavailable, practice still starts with a warning that changes may not persist.

## Exam interface

The information screen explains the test before **Start test** begins the timer. The exam uses a dark header, boxed countdown, independently scrolling passage and question panes, instruction banners, Part tabs and all 40 question buttons. Review flags make buttons circular; Previous/Next crosses parts. Settings offers Regular (20px), Large (23px), Extra Large (27px), and three contrast schemes. Full screen, Hide/Resume, question-type Help, right-click highlights/notes and native copy/paste are available.

Only the two embedded original tests can be started. Retired imported material is ignored, and attempts tied to it are not resumed. Completed history remains available. Answer keys are included in the browser bundle; hiding them is a practice feature.

The interface follows [IDP’s official computer-test guidance](https://ielts.idp.com/prepare/article-how-computer-delivered-ielts-works) and the supplied frame descriptions. A complete versioned 2026 visual specification was not available to verify exact dimensions, colours, spacing or regional variants. No IELTS or Cambridge logos or artwork are used. Results intentionally retain score-first feedback and confirmed answer/explanation reveal.

## ✅ Development and checks

Requires Node.js 22 and npm.

```sh
npm ci
npm run dev
npm run check
npm run build
```

`npm run check` validates both embedded tests, article lengths, numbering, answer keys, alternatives, option membership and grading. `checks/browser-check.ts` checks the app against an explicitly chosen loopback server:

```sh
CHECK_SITE_PASSWORD=your-local-test-password CHECK_BASE_URL=http://127.0.0.1:3000 npx tsx checks/browser-check.ts
```

No database, external fonts, analytics or upload API is used. The interface is an independent approximation of an on-computer reading test.

## 🐳 Docker deployment

The Node 22 Alpine image uses Next.js standalone output, a non-root user and a healthcheck. The operator can deploy after review:

```sh
docker compose up -d --build
```

Compose exposes the app on `127.0.0.1:18893`; the existing tunnel serves `https://ielts.9l.nz`. Building and checking source does not deploy it.

## Private access

The site is private and uses password-only login, with no accounts or usernames. Set `SITE_PASSWORD` and a long random `SESSION_SECRET` in the server `.env` file; `.env.example` contains placeholders only. Compose loads `.env` at runtime. Missing settings disable login. Secrets are never needed for the build.

To change the password, edit the server `.env` and recreate the container (`docker compose up -d --force-recreate`) so it restarts with the updated environment. Change `SESSION_SECRET` too to invalidate existing sessions; otherwise they expire after 30 days. Log out clears the session cookie without deleting local practice history.

Login attempts are limited per IP in each server process (five attempts per 15 minutes, reset after success). The upstream proxy must replace forwarded IP headers. Limits reset on restart and are not shared between replicas.
