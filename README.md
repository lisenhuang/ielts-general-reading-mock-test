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

The two original tests keep their embedded answer keys. C19-1 loads structured text and questions only through an authenticated runtime API and has no bundled answer key. Retired imported material is ignored; completed original-test history remains available.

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

No database, external fonts or analytics are used. C19-1 submissions go to authenticated scoring routes. The interface is an independent approximation of an on-computer reading test.

## 🐳 Docker deployment

The Node 22 Alpine image uses Next.js standalone output, a non-root user and a healthcheck. The operator can deploy after review:

```sh
docker compose up -d --build ielts-mock
```

Compose exposes the app on `127.0.0.1:18893`; the existing tunnel serves `https://ielts.9l.nz`. Building and checking source does not deploy it.

## Private access

The site is private and uses password-only login, with no accounts or usernames. Set `SITE_PASSWORD` and a long random `SESSION_SECRET` in the server `.env` file; `.env.example` contains placeholders only. Compose loads `.env` at runtime. Missing settings disable login. Secrets are never needed for the build.

To change the password, edit the server `.env` and recreate the container (`docker compose up -d --force-recreate`) so it restarts with the updated environment. Change `SESSION_SECRET` too to invalidate existing sessions; otherwise they expire after 30 days. Log out clears the session cookie without deleting local practice history.

Login attempts are limited per IP in each server process (five attempts per 15 minutes, reset after success). The upstream proxy must replace forwarded IP headers. Limits reset on restart and are not shared between replicas.

## 🔒 Private structured Reading · C19-1

C19-1 provides selectable passages on the left and actual questions on the right, with independently scrolling panes. Only the current Part and its question navigator are displayed. Radios, matching dropdowns and inline completion blanks follow each group’s instructions. Selection tools support yellow highlights and notes in both panes; annotations use text offsets and persist with each attempt. Notes can be edited and deleted. Settings apply to both panes; mobile offers Passage/Questions tabs.

The information screen precedes the 60-minute timer. Review flags, answers, current question/Part, annotations and the deadline survive refresh in localStorage. Hide keeps the clock running; warnings appear at ten and five minutes. Submission asks for confirmation with unanswered/review counts, and automatically runs at zero. Results remain score-first, with confirmed answer/explanation reveal and unlimited retakes/history.

Private files stay outside the repository under `/root/ielts-private/c19-test1/`. Compose mounts the parent directory read-only at `/private`. `content.json` contains three sections with 14/13/13 sequential questions; `scoring.json` remains separate. Directories use mode 750 and files 640, readable by container group 1001. Source page images are retained privately but have no serving route.

`GET /api/c19-1/content` checks the session itself and returns an explicit content-only projection with `Cache-Control: private, no-store`. The score and reveal routes remain authenticated and never bundle the key. Missing/invalid files return generic errors without logging their contents. There is no setup or answer-key upload UI.

For isolated verification, `C19_CONTENT_FILE` and `C19_SCORING_FILE` override runtime file paths. After `npm run build`, run `npx tsx checks/c19-browser-check.ts`. It owns a loopback server with synthetic content and credentials, tests the structured workflow and captures a dummy-only screenshot at `/root/screenshot-c19-test1-structured.png`. Set `PLAYWRIGHT_BROWSERS_PATH` when needed. Unit tests use synthetic data only; private validation stays outside Git. Never commit private content, screenshots containing it, or `.env`.

This is an independent approximation of the supplied official-interface descriptions, without IELTS/Cambridge logos. Exact official pixel dimensions are not verified. Printed page/answer-sheet references are preserved in instructions and explained on the information screen.

Second-pass question components live in `components/QuestionTypes.tsx`: matching table/dropdown, bounded multi-selection, inline text completion, short answer, radio choice, and phrase-bank completion/matching. Structured group metadata supports `matchingStyle: 'table' | 'dropdown' | 'bank'`, `completionStyle: 'text' | 'bank'`, `choose: 2 | 3`, and `reuseOptions`. Without metadata, matching uses a table only when option labels and values are bare letters. A multi-answer group contains one numbered question record per scoring slot; the navigator treats the whole group as one unit. Phrase-bank answers retain option values, never display phrases. Reuse is off by default. Existing C19 matching groups retain descriptive dropdown choices.

The shared divider persists a 30–70% split under `ielts:pane-ratio`; pointer input covers mouse/touch, arrows adjust it, and double-click/Home resets it. Both players share completion and choice controls and the neutral computer-test visual system. Finish section opens the final submission confirmation; Pause conceals the screen while time continues, and Exit retains the draft. The C19 browser suite also exercises invented table, phrase-bank and choose-two content; screenshot artifacts contain only dummy text. The homepage screenshot is `/root/screenshot-ielts-homepage.png`.

### Private C18-1 and revealed answer review

The library lists C19-1, C18-1, then the two original General Training practice tests.
C18-1 uses `/c18-1` and authenticated, no-store `/api/c18-1/{content,score,reveal}` routes.
Its runtime files are `/root/ielts-private/c18-test1/content.json` and `scoring.json`
(on the container's read-only `/private` mount). C19 keeps its existing routes and storage keys.
Neither book's passages, keys, explanations, PDFs nor page renders belong in Git or the image.
The shared private readers select only the two fixed test IDs; content responses explicitly
project passage/question fields, scoring returns only score and correctness, and Reveal
returns answers/explanations only after the UI's warning confirmation.

First submission shows score and right/wrong marks, with **Try again** before Reveal.
Revealed review uses the test layout with disabled answer controls, green/red selections,
correct choices, expandable **解析 Explanation**, answer strips per group, per-Part result
navigation, and a pinned Band/Total/Wrong/Correct summary. All four tests share this view.
The General Training band estimate is labelled approximate and version-dependent;
`checks/band.test.ts` verifies every score from 0 through 40 and every conversion boundary.
Private attempts keep separate browser histories and record whether answers were revealed;
answer keys themselves are fetched at runtime rather than stored in those histories.

Validation: `npm run check`, `npx tsc --noEmit`, `npm run build`,
`npx tsx checks/review-browser-check.ts`, and
`CHECK_ORIGINAL=1 npx tsx checks/c19-browser-check.ts`.
Browser suites use isolated servers and invented private fixtures. Set
`PLAYWRIGHT_BROWSERS_PATH` if browsers are installed outside Playwright's default location.
The review suite writes `screenshot-result-review.png` (original practice/dummy attempt)
and `screenshot-c18-list.png` (library only). Screenshots are ignored by Git and Docker.
