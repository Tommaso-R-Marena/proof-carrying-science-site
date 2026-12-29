# Reconciliation of the website pull requests open on 28 December 2026

Prepared by Claude at the owner's request. **No independent person has reviewed it.** It records where
each change came from; it is not proof that the code is correct.

| Pull request | What happened |
| --- | --- |
| #162 Rogue Below on the Games page, Wrangler 4.177.0 | merged first, as `de5c242` |
| #149 ClaimCheck page | merged; readings by the Nemotron model left out, the others re-checked with Lean 4.28.0 |
| #150 Cloudflare baseline notes | merged; details about an access token removed |
| #151, #152, #157 scheduled jobs and recoverable mail | merged; a fallback keeps mail working until migration 0026 is applied |
| #153 security headers and caching | merged |
| #155 source-review dossiers | merged; one obsolete workflow step removed |
| #156 deployment provenance check | merged; details about an access token removed |
| #158, #159, #161 action and Playwright updates | merged |
| #160 Wrangler 4.169.0 | superseded by 4.177.0; its head is recorded, its change is not used |

## What the check does

`scripts/check_reconciled_prs.py` compares the committed tree with one retained source commit, named by
its exact id and kept by the branch `archive/source-intake-20261229`, which contains the three before it,
`archive/source-intake-20261228-3`, `archive/source-intake-20261228-2` and `archive/source-intake-20261228`. **Do not delete these branches.** (In
November this was a tag; the tool used today could not push tags.) Every original pull
request head and the retained commit of 5 November 2026 are ancestors of it. Added, missing or changed
files fail the check, except the four integration files it lists. `public/` must equal the retained
commit's `public/`; before, it had to equal an older `main`, so no page could change at all.

`docs/reconciliation/OPEN_PRS_20261228.json` lists all heads, for both repositories. The earlier
registry `OPEN_PRS.json` and its tag are kept unchanged.

## What this does not change

- **The database.** Migration `0026_cron_mail_outbox.sql` is in the repository but has not been applied.
- **Required checks, rulesets, secrets and the Worker's settings.**

This check is not a required one, and it fails for any later change until a new intake is recorded. That
is how it was designed in November.

## Second intake, the same day

The first change after the reconciliation was made the same day, so the retained source was recorded again:

- The account API runs next to its database (`placement` in `wrangler.jsonc`, a free setting).
- The task list needs two rounds of database reads instead of three, or six when signed in. Its answers
  were compared byte for byte with the old version on a local copy, signed in and out.
- Fix: when a visit to the task list expired a reservation, the notice went into the outbox that migration
  0026 will empty. That migration has not been applied, so the notice would never have been sent. It is
  now sent directly, as the hourly job already did. `scripts/test_local_cron_fallback.sh` covers this and
  fails on the old code.
- The privacy page says what the Rogue Below game's new person check does.

The live database was not changed.

## Third intake, the same day

The owner asked for a first simple product with a demo that is easy to understand. This change adds it: the
page Paper Check (`public/paper-check.html`), described in `docs/PAPER_CHECK_V1.md`. Shared files that
changed with it:

- The home page's first button now opens Paper Check. The three earlier choices stay.
- The help registry has one new entry. `docs/evidence/site-clarity-v3/` records a fresh browser run over all
  pages; the pinned digest in `scripts/verify_browser_ui_sources.mjs` names that record, which keeps the two
  before it unchanged. The owner had said that Claude may approve changes; no person has reviewed the exact
  bytes.
- `scripts/check_site.py` allows five more links: Lean's online checker and the four open projects used.
- `public/vendor/pdfjs-6.5.438/` holds PDF.js, unchanged. It is loaded only when someone opens a PDF.
- The main gate runs the new tests, has Lean check the generated proofs, and walks through the page in a
  browser.

The Worker, its settings and the live database were not changed.

## Fourth intake, 29 December 2026

Paper Check has one more check: a sentence whose words and p-value say opposite things
(`public/paper-check-words.mjs`, described in `docs/PAPER_CHECK_V1.md`). The change touches only Paper Check's
own files, its entry in `public/runtime-connections.json`, its tests and its evidence. The owner asked Claude
to keep improving the project; no person has reviewed the exact bytes. The Worker, its settings and the live
database were not changed.
