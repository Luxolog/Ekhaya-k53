# K53 Content Source Audit

Audit date: 2026-12-15  
Project: Ekhaya K53  
Repository: `Luxolog/Ekhaya-k53`  
Branch: `foundation/supabase-central-k53`

## Candidate source material found in the Library

### 1. `TEST 1 (002)(2).doc`

- File type: Microsoft Word document.
- Size: approximately 8.8 MB.
- Converted locally for inspection to a 30-page PDF; the original Library file was not modified.
- The document metadata identifies the title as `IMSOR'S DRIVERS TRAINING ACADEMY` and author as `Ripcurl`.
- The first pages contain multiple-choice learner-driver questions, road-sign illustrations and red-highlighted answer choices.
- Pages 1–3 were visually inspected. The red highlighting is not preserved in plain-text extraction.
- The document therefore cannot safely be ingested through plain-text extraction alone; question diagrams and answer selections must be read from the source pages.

### 2. Pasted question text files

Two Library files, `Pasted text(20261120-122508).txt` and `Pasted text(20261120-122608).txt`, contain largely overlapping question text from the same general question-paper material. The text contains OCR/formatting defects, duplicate option labels, incomplete diagram references and missing visual answer markings. Treat them as extraction aids only, not as authoritative answer-key sources.

### 3. Project scope documents

The Coki's Driving School scope documents specify that the platform's questions and answers must follow approved K53 learning and examination content. They describe the required learning and test functionality but are not themselves a K53 content manual or a licence to reuse third-party examination papers.

## Content decision

**No question content has been imported into Supabase as part of this audit.**

The candidate test paper appears to be attributed to a third-party driving academy. No permission, licence or written authorisation to reproduce or distribute that material was found in the available Library records. Do not publish or bulk-import it into Ekhaya K53 until the user confirms that Ekhaya has permission to use it or provides an authorised source.

Even after permission is confirmed:

1. Keep all imported questions in draft status.
2. Preserve document title, source page and any source identifier.
3. Extract answer keys only from clearly visible marked choices; ambiguous or missing markings must remain null.
4. Attach the original sign/diagram image to every question that depends on it.
5. Have a qualified reviewer verify each answer against current authorised South African K53 material and applicable road rules.
6. Do not approve or publish a question merely because the source paper marks an answer in red.
7. Keep the answer key in the private answer-key table and test learner-facing access.

## Platform readiness implications

- The CSV importer now accepts a blank `correct_option` and saves the item through the imported-question draft RPC, preserving source reference and allowing a null private answer key. The matching database migration is still pending.
- The PDF import UI and Edge Function source exist in the development branch, but the connected Supabase project currently has only `k53-ai-draft-question` deployed. `k53-ai-import-test` is not deployed and must not be described as live.
- The connected database currently has one question and no test templates. There is not yet a verified, publishable K53 content pack.

## Approval/dependency

Before the candidate third-party paper is used as the first content pack, obtain written confirmation that Ekhaya may reproduce and adapt it for this platform. If permission cannot be confirmed, use an authorised K53 manual/question source instead.

This report records a source audit only. It does not authorise a database import, migration, Edge Function deployment, school activation or application deployment.
