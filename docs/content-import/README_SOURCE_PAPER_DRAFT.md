# K53 Source Paper Draft Import — Review Manifest

Source: `TEST 1 (002)(4).pdf` (30-page user-uploaded PDF)  
Preparation date: 2026-12-15  
User confirmed Ekhaya's authorisation to use the paper: 2026-12-15  
Status: **Prepared for draft import only; not imported into Supabase**

## Extraction result

- 4 demonstration questions transcribed into the accompanying `k53-source-paper-demo-draft-import.csv`.
- 128 numbered main-test questions identified on PDF pages 2–30; 125 rows transcribed into `k53-source-paper-draft-import.csv`.
- All answer keys are deliberately blank. Red highlighting in the source is retained as source evidence, not treated as an approved answer key.
- Each CSV row carries a stable source question code and the PDF page reference.
- Both CSV files match the Content Manager's required columns and 2–6 sequential option validation. They are prepared for draft import only after the required database migration is approved and applied.

## Excluded from the main-test CSV pending source resolution

| Source question | PDF page | Reason |
|---|---:|---|
| 55 | 15 | The three answer choices are sign images. Original A/B/C sign crops have now been extracted into a separate image bundle; this question still needs a supported way to associate the three images with their answer options in the platform. |
| 85 | 21 | Option B is visibly corrupted as `5d6`; the actual option text is not recoverable from the page. |
| 106 | 25 | Option C is visibly truncated in the source paper after “may pass or overtake on the right only before”. Do not invent the missing continuation. |

Question 63 (PDF page 17) has duplicated option labels in the source (B/B). The first and second option texts were transcribed in visual order as A and B; this anomaly is explicitly recorded in its source reference and still requires review.

## Illustration extraction

- Question 55's original A, B and C sign images were extracted from the source PDF without redrawing or changing the artwork.
- A combined question panel was also exported for reviewer convenience.
- Other image-bearing questions throughout the paper still need a complete page-by-page image-to-question association pass before learner release.

## Mandatory review before approval

1. Compare every imported question and option against its referenced PDF page.
2. Attach original diagram/sign/road-marking crops to all illustration-dependent questions. Do not substitute generated signs.
3. Verify all answer keys against current authorised South African K53 material; never infer correctness from red highlighting alone.
4. Resolve main-test questions 55, 85 and 106 from an authorised complete source/platform image-option implementation before adding them.
5. Check duplicates and factual currency, especially road rules and numeric limits.
6. Keep every row in draft/review status until a qualified reviewer approves it.

## Safety boundary

These are transcription/preparation artifacts only. They do not run a database import, apply migrations, deploy Edge Functions, activate a school, or deploy the application. Production and live database changes remain subject to Luxolo's explicit approval.
