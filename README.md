# 📖 IELTS General Training Mock Tests

Password-only IELTS General Training practice at `ielts.9l.nz`. The library groups Cambridge IELTS 19 and 18, each with four Reading and four Writing tests. Private material is loaded only by authenticated server APIs.

| 📚 Collection | Reading | Writing |
| --- | --- | --- |
| Cambridge IELTS 19 | 4 × 40 questions | 4 × 2 tasks |
| Cambridge IELTS 18 | 4 × 40 questions | 4 × 2 tasks |

## ▶️ Start, resume and history

**Start**, **Try again**, and **Retake** open the information page. The timer starts only when **Start test** is clicked there, opening a fresh 60-minute test with blank responses and Part 1 / Task 1 selected. A separate **Resume** link appears when a draft exists; its timer continues while away. Refresh resumes the active draft. Starting fresh first preserves the outgoing draft under its `draft-backup` or `progress-backup` key. Help also contains instructions.

Reading history and library cards show raw scores with approximate General Training bands; history also shows improvement. Writing history shows both word counts, duration and changes. Each supports **Delete attempt** and **Clear all history**, with a native focus-trapping confirmation dialog, attempt details, Cancel, and Escape cancellation. Deletion recalculates statistics. Drafts and history stay in the browser.

## Records

The authenticated `/records` page combines all 16 tests into a timeline grouped by local date, with All / Reading / Writing filters. It reads the existing history keys without migration. Cards link to individual saved attempts and information pages, and deletion is shared with per-test History. Writing displays word counts and duration. New Reading attempts record duration; older attempts show a dash. Band scores are approximate.

## 📍 Reading review

Submission and saved history use the same read-only test layout. Only selected responses receive red/green result styling. Correct answers and explanations render inside expanded **Explanation**. The Part navigator and Band/Total/Wrong/Correct summary remain visible.

**📍 Show in passage** switches to the relevant Part, opens the Passage tab on mobile, and centres the highlighted evidence in the left pane. The yellow mark has an outline, a brief animation respecting reduced motion, an accessible announcement, and **Clear highlight**. It persists until cleared or replaced. Absence anchors use **Show relevant paragraph** and explain that the information is not mentioned. Notes and user highlights retain their own boundaries.

Private scoring entries contain `{section, blockIndex, start, end, kind}` evidence, using zero-based offsets into a passage block's text. Kinds are `sentence`, `paragraph`, or `absence`. Structural validation checks all 320 anchors; lexical derivation should be checked against the source when maintaining evidence. Private audit/override files remain outside Git.

## ✍️ Writing

All eight tests contain two tasks with 150/250-word minimums. The split prompt/editor view includes live word counts, task tabs, annotations, resizable panes, settings, autosave, timer warnings, automatic submission, and mobile tabs. Native clipboard/undo works; spellcheck is disabled. Submission starts an unofficial AI band estimate. The result, History and Records details share the same review. Each task includes criterion scores, reasons, immediate fixes and improvement advice with short quotations, sentence rewrites, vocabulary alternatives, structure feedback and ranked practice steps. Overall feedback gives three priorities and explains the gap to Band 7.0.

New estimates and **Re-estimate** use `gpt-6.3-astra` with `ultra` reasoning. Keep the review page open while the status shows the queue or scoring progress. The model has up to 15 minutes, and the browser allows 20 minutes plus queue time.

History, Records and JSON export/import preserve the original model, bands, criteria and advice for both `gpt-6-astra` and `gpt-6.3-astra`. Opening a saved estimate does not rescore it. Missing or invalid advice leaves the scores visible. Very short responses may have too little evidence for advice. See [the private scorer](scoring/README.md) for job handling and privacy.

## 🔒 Private runtime data

| Reading ID | Private directory | Reading env prefix | Writing ID |
| --- | --- | --- | --- |
| `c19-1` | `c19-test1` | `C19` | `c19-writing-1` |
| `c19-2` | `c19-test2` | `C19T2` | `c19-writing-2` |
| `c19-3` | `c19-test3` | `C19T3` | `c19-writing-3` |
| `c19-4` | `c19-test4` | `C19T4` | `c19-writing-4` |
| `c18-1` | `c18-test1` | `C18` | `c18-writing-1` |
| `c18-2` | `c18-test2` | `C18T2` | `c18-writing-2` |
| `c18-3` | `c18-test3` | `C18T3` | `c18-writing-3` |
| `c18-4` | `c18-test4` | `C18T4` | `c18-writing-4` |

Compose mounts `/root/ielts-private` read-only at `/private`. Each directory contains `content.json`, `scoring.json`, and `writing.json`; directories use mode 750, files 640 and group 1001. `PRIVATE_CONTENT_DIR` overrides the root. Reading overrides use `<PREFIX>_CONTENT_FILE` and `<PREFIX>_SCORING_FILE`; Writing overrides use names such as `C19_WRITING_1_FILE`.

APIs at `/api/<id>/{content,score,reveal,writing-content}` independently verify sessions and return `Cache-Control: private, no-store`. Score returns results only. Reveal returns answers, explanations and evidence. Guests receive 401; unknown IDs return 404; unavailable files return generic errors. Private source text, answer keys, credentials, PDFs and page renders must never enter Git, client bundles, screenshots or logs. Source Writing images are deleted after validation.

Reading storage uses `ielts-mock:<id>:<kind>`; Writing uses `ielts-mock:writing-<kind>:<id>`. Display settings and pane size persist separately. Clearing browser storage removes local work.

## 🧪 Checks and deployment

```sh
npm run check
npx tsc --noEmit
node --require ./checks/no-env.cjs node_modules/next/dist/bin/next build
npx tsx checks/records-browser-check.ts
npx tsx checks/c19-browser-check.ts
npx tsx checks/review-browser-check.ts
npx tsx checks/writing-browser-check.ts
npx tsx checks/writing-review-browser-check.ts
python3 -m unittest discover -s scoring -p 'test_*.py'
docker compose up -d --build ielts-mock
```

Browser suites run isolated loopback servers with synthetic fixtures and credentials; `.env` loading is disabled. Set `PLAYWRIGHT_BROWSERS_PATH` if needed. They cover authentication, scoring, result-only review, evidence location/clearing, desktop/mobile, history, fresh starts, draft backups, timer expiry, and Writing regression. Dummy screenshot: `.checks/review-locate-dummy.png` (1440×1000). Screenshots and build artifacts are ignored by Git and Docker.

Before release, screen staged code and client bundles for private fragments/secrets. Verify authenticated content, all 320 reveal anchors and all 16 Writing tasks; check guest rejection, container health and neighbouring sites. The General Training Reading band is approximate and version-dependent. This workspace is independent and is not affiliated with IELTS.
