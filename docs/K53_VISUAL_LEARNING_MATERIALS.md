# K53 Visual Learning Materials

## Purpose
Provide a visual study library for South African K53 learner drivers. The platform owner can author and publish central material; a school owner can author school-private material for their own tenant. Learners see central published content and published content from their own school only.

## Lesson fields
- Category (Road signs, traffic signals, road markings, rules of the road, controls, hazard perception)
- Title, unique slug, short summary
- Rich lesson body with headings, lists and safety notes
- Learning objectives
- Optional illustration/photo stored in a managed media bucket
- Image alt text, caption and a specific explanation of what the image depicts / how a learner should interpret it
- Draft / published / archived status and ordering

## Learner experience
- Browse by category and search lesson title/summary
- Lesson page with image, caption, image-specific explanation, learning objectives and full text
- Responsive image sizing, accessible alt text, readable content and previous/next navigation
- Optional quiz/questions linked to the lesson in a later phase
- Published central lessons are available across schools; school-owned lessons are tenant-private

## Authoring workflow
1. Platform admin creates a central lesson or school owner creates a school-owned lesson.
2. Add title, category, summary, objectives and lesson explanation.
3. Upload image to private managed storage; save its storage path, not a public arbitrary URL.
4. Provide descriptive alt text and explain the image in learner-friendly terms.
5. Save draft, preview the learner view, then publish.
6. Review / archive material when guidance changes.

## Security and quality
- RLS on public.k53_learning_materials enforces central admin or school manager authoring and tenant boundaries.
- Learners can read published central content and published content belonging to their active school membership only.
- School A must never read School B draft or published lessons.
- No claim that user-uploaded or AI-generated illustrations are official government road signs; mark educational illustrations clearly and use verified references for legal guidance.
- Check image upload size/type, sanitize rich text, use accessible alt text, and ensure K53 rules/signs are reviewed against current South African sources before publishing.

## Current implementation status
The initial database migration creates the learning-material record, metadata, publication lifecycle, indexes and RLS. Frontend authoring, image upload/storage bucket policies, learner lesson views, search/navigation and regression tests still need implementation and validation. Do not apply this migration to live Supabase until it is reviewed and explicitly approved.
