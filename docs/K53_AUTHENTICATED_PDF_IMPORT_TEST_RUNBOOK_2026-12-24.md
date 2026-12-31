# K53 Source PDF Import — Authenticated Test Runbook (2026-12-24)

## Purpose
Run the user's supplied 30-page test paper through the real authenticated Test Paper Import flow without publishing content or applying a production migration.

## Source-file preflight (local file audit)
- File: `TEST 1 (002).pdf`
- PDF metadata title: IMSOR’S DRIVERS TRAINING ACADEMY
- PDF producer: Microsoft Word 2013
- Page count: 30
- File size: 1,146,532 bytes (~1.15 MB), below the importer 15 MB limit
- `pdftotext -layout` extracted 32,249 characters
- Text-only line-number heuristic saw 112 number-like lines, 109 unique, with 2, 3, 4 repeated; apparent gaps: 8, 17, 33, 38, 56, 68, 69, 78, 80, 81, 85, 87, 102, 103, 109, 113, 120, 123, 126.

## Interpretation
This heuristic is not a question-count verdict. PDF text layout may put numbers inline, in image regions, or in multi-column/diagram formatting. The source must be visually checked page-by-page against the generated list. Do not automatically renumber, fabricate missing items, or save extraction gaps as complete.

## Authenticated execution
1. Sign in to Ekhaya K53 with an approved `platform_owner`, `content_admin`, or `support_admin` account.
2. Open Content Manager / Question Bank and choose a draft or review content version and an active K53 category.
3. Open **Upload document/Test**, select this PDF, and confirm the upload is ready.
4. Use the prompt: `Extract every multiple-choice question faithfully from the PDF, preserve wording and option order, associate every diagram/sign with its source page, flag uncertain OCR, do not infer answers, and do not omit questions. Return drafts for review only.`
5. Click **Generate questions**. Record the response count and any server error. If the call returns 401/403/503/502, stop and resolve session, role, secrets, or upstream error; do not bypass authorization.
6. Compare generated rows against all 30 source pages. Confirm every question number, prompt, option and source-page reference. Inspect every sign/diagram/image association at full size.
7. Keep correct answers blank. Independently verify answers against a reliable authorized K53 source; never trust PDF red highlighting or generated answers as authoritative.
8. Select only rows that pass source fidelity. Save to **draft** only; retain the import batch code and list of rejected/uncertain rows.
9. Confirm draft count and attached image metadata in Question Bank. Do not publish, assign to learners, or promote the version until an authorized reviewer signs off.

## Acceptance criteria
- The source file is accepted and the authenticated function returns structured questions without timeout/error.
- All source questions are accounted for, with explicit dispositions for missing, duplicate, unreadable or image-dependent items.
- No invented wording/options; no inferred answer keys.
- Diagram-dependent rows have the correct source image attached and visually reviewed, or remain unsaved.
- Saved records remain draft/review; no learner-visible publication.
- Import results, warnings, rejected rows and source attribution are recorded for audit.

## Current limitation
The connected Supabase project reports `k53-ai-import-test` active (version 2, JWT verification enabled). This repository/chat tooling cannot impersonate the authenticated content-admin browser session or safely submit a privileged import with the user's session token. The actual Generate → Review → Save Draft run must be performed in the signed-in admin UI. No migration, live data write, merge, or deployment is authorized by this runbook.
