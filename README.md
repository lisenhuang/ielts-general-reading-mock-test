# 📖 Reading + Writing Room

Log in with the shared site password, choose a test, read the information, and press **Start test**. Two complete original practice tests in IELTS General Training Reading format are included. They are independent practice material, not official tests.

```text
Log in → Choose test → Instructions → Start test → Submit
                                                    ↓
                               Red/green review + answers + 解析
                                      ↙             ↘
                                  History        Try again → Instructions
```

| Test | Part 1: everyday life | Part 2: work | Part 3: longer article |
| --- | --- | --- | --- |
| General Training Reading — Practice Test 1 | Repair morning, library loans, shuttle | Museum recruitment and deliveries | The quiet value of a public seat |
| General Training Reading — Practice Test 2 | Swimming pool, garden plots, walking group | Nursery induction and dispatch | Every drop tells part of a story |

Each test has **3 sections, 40 questions and 60 minutes**, with multiple choice, matching, true/false/not given, yes/no/not given, completion and short answers. Typed answers include word limits and accepted alternatives. All 80 questions have explanations.

## 🖥️ Practice and history

The computer-test-style player includes split reading/answer panes, highlighting, notes, full screen where supported, Hide, Settings, Help, Part tabs, questions 1–40 and review flags. The timer continues while hidden or away; expired attempts submit on return. Refresh and Resume preserve your work.

Submission opens a read-only red/green review in the test layout immediately, with 解析 explanations, 正确答案 strips, and a pinned Band/Total/Wrong/Correct summary. There is no reveal gate. Retakes are unlimited.

History is saved in this browser’s localStorage, separately for `practice-1` and `practice-2`, using the existing `ielts-mock:history:<id>` key pattern. It includes date, score, best score, changes from the previous and first attempts, and reveal status. Retired test history keys are left untouched. Browser data does not sync across devices; clearing site data removes history. If storage is unavailable, practice still starts with a warning that changes may not persist.

## Exam interface

The information screen explains the test before **Start test** begins the timer. The exam uses a dark header, boxed countdown, independently scrolling passage and question panes, instruction banners, Part tabs and all 40 question buttons. Review flags make buttons circular; Previous/Next crosses parts. Settings offers Regular (20px), Large (23px), Extra Large (27px), and three contrast schemes. Full screen, Hide/Resume, question-type Help, right-click highlights/notes and native copy/paste are available.

The two original tests keep their embedded answer keys. All eight private tests load structured text and questions only through an authenticated runtime API and has no bundled answer key. Retired imported material is ignored; completed original-test history remains available.

The interface follows [IDP’s official computer-test guidance](https://ielts.idp.com/prepare/article-how-computer-delivered-ielts-works) and the supplied frame descriptions. A complete versioned 2026 visual specification was not available to verify exact dimensions, colours, spacing or regional variants. No IELTS or Cambridge logos or artwork are used. Submission opens the red/green review directly in the test layout, with answers and explanations.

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

No database, external fonts or analytics are used. Private test submissions go to authenticated scoring routes. The interface is an independent approximation of an on-computer reading test.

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

## 🔒 Eight private structured Reading tests · C19 / C18

Each private test provides selectable passages on the left and actual questions on the right, with independently scrolling panes. Only the current Part and its question navigator are displayed. Radios, matching dropdowns and inline completion blanks follow each group’s instructions. Selection tools support yellow highlights and notes in both panes; annotations use text offsets and persist with each attempt. Notes can be edited and deleted. Settings apply to both panes; mobile offers Passage/Questions tabs.

The information screen precedes the 60-minute timer. Review flags, answers, current question/Part, annotations and the deadline survive refresh in localStorage. Hide keeps the clock running; warnings appear at ten and five minutes. Submission asks for confirmation with unanswered/review counts, and automatically runs at zero. Submission opens the red/green review directly, with unlimited retakes/history.

Private files stay server-only outside the repository, under `PRIVATE_CONTENT_DIR` (default `/private`). The operator supplies `content.json` and `scoring.json` in each directory listed below. Compose mounts the parent directory read-only at `/private`. `content.json` contains three sections with 14/13/13 sequential questions; `scoring.json` remains separate. Directories use mode 750 and files 640, readable by container group 1001. Source page images are retained privately but have no serving route.

`GET /api/c19-1/content` checks the session itself and returns an explicit content-only projection with `Cache-Control: private, no-store`. The score and reveal routes remain authenticated and never bundle the key. Missing/invalid files return generic errors without logging their contents. There is no setup or answer-key upload UI.

For isolated verification, `C19_CONTENT_FILE` and `C19_SCORING_FILE` override runtime file paths. After `npm run build`, run `npx tsx checks/c19-browser-check.ts`. It owns a loopback server with synthetic content and credentials, tests the structured workflow and captures a dummy-only screenshot at `.checks/structured-dummy.png`. Set `PLAYWRIGHT_BROWSERS_PATH` when needed. Unit tests use synthetic data only; private validation stays outside Git. Never commit private content, screenshots containing it, or `.env`.

This is an independent approximation of the supplied official-interface descriptions, without IELTS/Cambridge logos. Exact official pixel dimensions are not verified. Printed page/answer-sheet references are preserved in instructions and explained on the information screen.

Second-pass question components live in `components/QuestionTypes.tsx`: matching table/dropdown, bounded multi-selection, inline text completion, short answer, radio choice, and phrase-bank completion/matching. Structured group metadata supports `matchingStyle: 'table' | 'dropdown' | 'bank'`, `completionStyle: 'text' | 'bank'`, `choose: 2 | 3`, and `reuseOptions`. Without metadata, matching uses a table only when option labels and values are bare letters. A multi-answer group contains one numbered question record per scoring slot; the navigator treats the whole group as one unit. Phrase-bank answers retain option values, never display phrases. Reuse is off by default. Existing C19 matching groups retain descriptive dropdown choices.

The shared divider persists a 30–70% split under `ielts:pane-ratio`; pointer input covers mouse/touch, arrows adjust it, and double-click/Home resets it. Both players share completion and choice controls and the neutral computer-test visual system. Finish section opens the final submission confirmation; Pause conceals the screen while time continues, and Exit retains the draft. The C19 browser suite also exercises invented table, phrase-bank and choose-two content; screenshot artifacts contain only dummy text. The homepage screenshot is `.checks/homepage-dummy.png`.

### C19 / C18 library and direct answer review

The library groups Cambridge IELTS 19 Tests 1–4 first, Cambridge IELTS 18 Tests 1–4
second, then the two original General Training practice tests. Each card shows its own
attempt count, best/last score, Start and History links.

| ID / page | Runtime directory | Environment prefix |
| --- | --- | --- |
| `c19-1` | `c19-test1` | `C19` |
| `c19-2` | `c19-test2` | `C19T2` |
| `c19-3` | `c19-test3` | `C19T3` |
| `c19-4` | `c19-test4` | `C19T4` |
| `c18-1` | `c18-test1` | `C18` |
| `c18-2` | `c18-test2` | `C18T2` |
| `c18-3` | `c18-test3` | `C18T3` |
| `c18-4` | `c18-test4` | `C18T4` |

The operator supplies the eight directories on the read-only private mount. Optional
`<PREFIX>_CONTENT_FILE` and `<PREFIX>_SCORING_FILE` override individual runtime paths;
the existing `C19` and `C18` prefixes remain unchanged. No private passages, questions,
answers, explanations, PDFs or page renders belong in GitHub or the client bundle.
This repository and its checks contain only synthetic fixtures and original practice material.

Shared dynamic pages use `/<testId>` and APIs use `/api/<testId>/{content,score,reveal}`.
Unknown IDs return 404. Known pages redirect guests to password-only login; all three
APIs return 401 without a valid session and check authentication in their handlers too.
Responses use `Cache-Control: private, no-store`. Content projects only passage/question
fields, score returns only `{score, correct}`, and reveal automatically supplies
answers/explanations after scoring and when opening a saved review. Scoring input validation
is shared across all eight tests. Missing or invalid private files return generic 503 errors.

Private storage keys remain `ielts-mock:<testId>:<kind>`, including the existing C19-1
and C18-1 histories. Each test has independent drafts, attempts, history and retakes.

Submission goes directly to review, with no intermediate results page or reveal gate.
Review uses the test layout with disabled answer controls, green/red selections,
correct choices, expandable **解析 Explanation**, **正确答案：** strips at the bottom of each group, per-Part result
navigation, and a pinned Band/Total/Wrong/Correct summary. All ten tests share this view. **Try again**, **History**, and **Exit** sit in the summary bar.
The **原文高亮** toggle defaults off and highlights only a paragraph explicitly referenced
by the current explanation (labels, numbers, English ordinals, or 第N段). It skips headings,
clears when no reference exists, and provides no inferred evidence or translation.
Private review loading failures retain the scored attempt and offer **Retry loading review**;
restored and historical attempts load automatically once, without retry loops.
The General Training band estimate is labelled approximate and version-dependent;
`checks/band.test.ts` verifies every score from 0 through 40 and every conversion boundary.
Private attempts keep separate browser histories and record whether answers were revealed;
answer keys themselves are fetched at runtime rather than stored in those histories.

Validation: `npm run check`, `npx tsc --noEmit`, `npm run build`,
`npx tsx checks/review-browser-check.ts`, and
`CHECK_ORIGINAL=1 npx tsx checks/c19-browser-check.ts`.
Browser suites use isolated servers and invented private fixtures. Their servers preload
`checks/no-env.cjs` to disable automatic `.env` loading. For an isolated build use
`node --require ./checks/no-env.cjs node_modules/next/dist/bin/next build`. Set
`PLAYWRIGHT_BROWSERS_PATH` if browsers are installed outside Playwright's default location.
The review suite writes `screenshot-result-review.png` (original practice/dummy attempt)
, `screenshot-result-no-list.png` (synthetic private review at 1440×1000),
and `screenshot-test-list.png` (grouped eight-test library plus originals). Screenshots are ignored by Git and Docker.


## ✍️ Writing practice

| Collection | Ready | Awaiting corrected source pages |
| --- | --- | --- |
| Cambridge IELTS 19 | Tests 1–2 | Tests 3–4: Task 1 missing; supplied pairs include Speaking |
| Cambridge IELTS 18 | Tests 1–4 | — |

Eight Writing IDs are registered: `c19-writing-1..4` and `c18-writing-1..4`.
Six verified pairs are enabled; two source mismatches are explicitly unavailable.
Each enabled test has **2 tasks, 60 minutes, and 150/250-word minimums**.
The split prompt/editor player shares Reading’s exam theme, divider, settings and
navigation. It includes live word counts, highlight/notes, autosave, 10/5-minute
warnings, automatic submission, Pause/Hide, mobile tabs and unlimited retakes.
Native cut/copy/paste/undo work in the editor; spellcheck is off.
No scores, answers or model answers are supplied.

```text
Information → Writing → Confirm → Submitted → Read-only attempt
                  ↕                              ↕
             Browser draft                    History → Retake
```

`/<id>?history=1` lists date, duration, both word counts, totals and changes, with
read-only viewing and confirmed deletion. Keys are
`ielts-mock:writing-progress:<id>` and `ielts-mock:writing-history:<id>`.
History stays in this browser; clearing site data removes it. The timer continues
while away, including across refresh, and expired drafts submit on return.
Storage failures retain the draft and display a warning.

Private `writing.json` files live beside each test’s `content.json` on the read-only
private mount (directories 750, files 640, group 1001). Each contains an ID/title and
exactly two tasks with instructions, prompt, bullets, question and closing arrays.
`GET /api/<id>/writing-content` validates the session and schema, projects only
content fields and sends `Cache-Control: private, no-store`. All eight known APIs
return 401 to guests; the two blocked tests return generic 503 to authenticated users.
Private wording is never bundled or committed. The source folder is retained until
the missing pairs can be validated; it is not served by the app.

The interface follows [IDP’s computer-test guidance](https://ielts.idp.com/prepare/article-how-computer-delivered-ielts-works)
and [Writing timing guidance](https://ielts.idp.com/prepare/article-ielts-writing-time-management-tips),
with exact official pixels unverifiable. Run `npm run check`, `npx tsc --noEmit`,
`npm run build`, and `npx tsx checks/writing-browser-check.ts`. The Writing browser
suite starts an isolated loopback server with synthetic private files and credentials,
checks desktop/mobile and the full draft/history lifecycle, and saves only dummy
screenshots: `.checks/writing-dummy.png` and `.checks/writing-mobile-dummy.png`.
Individual runtime file overrides use `C19_WRITING_1_FILE` (and corresponding IDs).
Reading regression commands remain listed above.
