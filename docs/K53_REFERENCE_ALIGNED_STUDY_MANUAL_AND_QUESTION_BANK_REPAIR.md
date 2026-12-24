# Ekhaya K53 Question Bank + Study Manual Reference Alignment

Date: 2026-12-24
Repair branch: `fix/reference-aligned-question-study-bank-20261224`

## Reference structure

The content taxonomy is aligned to these owner-supplied public references:
- Coki Driving School: https://luxolog.github.io/coki-driving-school/index.html#home
- Inganathi K53: https://luxolog.github.io/inganathi-k53/

Coki presents a learner journey with **Learn Before You Test**, **Essential Knowledge**, **Rules of the Road**, **Road Signs**, **Vehicle Controls**, **Questions & Answers**, and practice tests. Inganathi organises the learning centre around **Rules of the Road**, **Road Signs & Markings**, and **Vehicle Controls**, with a 236-question practice-bank claim and 106 sign diagrams on its public reference page.

## Canonical Ekhaya K53 study/manual and question-bank categories

1. **Essential Knowledge** — learner licence process, responsibilities, vehicle safety, key figures and safe-driving foundations.
2. **Rules of the Road** — duties, speed limits, following distance, overtaking, lane use, intersections/right of way, traffic circles, turning/signalling, stopping/parking, lights/visibility, freeways, vulnerable road users, vehicle roadworthiness, loads/towing, seatbelts/helmets, accidents, alcohol/drugs, emergency vehicles, weather/hazards and defensive driving.
3. **Road Signs & Markings** — control/stop/yield, command/mandatory, prohibition/restriction, reservation, comprehensive, selective restriction plates, warning sign groups, temporary/roadworks, traffic signals, officer/driver hand signals, information/guidance/tourism signs, regulatory and warning road markings.
4. **Vehicle Controls** — labelled control diagrams, each control's function, task-to-control mappings, motorcycle controls and applied driving situations.
5. **Questions & Answers** — topic-linked practice questions, answer explanations, source reference and manual-topic backlink. No answer key should be visible before learner submission in scored tests.

## Content integrity gates

- Never label owner-created or generated practice material as an official examination bank.
- Preserve source provenance, page/diagram and licence/permission notes on imported questions.
- Keep ambiguous answers null and questions in draft/review status; do not guess from OCR or image descriptions.
- For sign/control questions, require the source diagram and verify image-to-question-to-options association.
- Each approved question has one verified answer (or explicitly supported multi-answer model), concise explanation, topic/category, difficulty, source reference and review status.
- Deduplicate by source identifier and meaning, not just exact wording.
- Publish only after answer-key review, visual review, learner-facing access checks and bank-to-manual topic coverage review.
- Keep the central bank school-independent; schools can assign content/tests without copying or changing canonical Ekhaya content.

## Existing content warning

The repository audit already identified a 125-row draft transcription of a 128-question source paper, missing question numbers 55, 85 and 106, blank unverified answer keys, and visual-review blockers. Those rows must not be treated as a complete or publishable bank. The current small public practice component is a UI demonstration, not a replacement for the central verified question bank.

## Change made in this repair branch

An additive Supabase migration seeds/updates the five canonical categories above. It intentionally does not insert guessed questions, fabricate correct answers, publish a content version, modify live Supabase, or deploy the application.
