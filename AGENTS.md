# Architecture Rules

- Centralize student guideline text in the supplementation screen and keep the reading notice on the student hub; retain the legacy visibility field for payload compatibility without gating student reads.

- Store unpublished protocol edits only in the coach-private `protocol_drafts` table; published student reads use `protocols.payload`.
- Save and publish protocols through `save_protocol_with_plan` with the current revision; this keeps snapshots, plans, and conflict detection atomic.
- Identify workout exercises by persisted `__id` and periodization overrides by `exerciseId`, retaining positional lookup only for legacy payloads.
- Per-exercise effort signals use the RIR scale (`exercise.flag` = `rir2`/`rir1`/`rir0` plus `exercise.flagScope` = `last`/`all`) and come only from the closed list in `src/lib/exerciseFlags.ts`, which also owns the colors (green/orange/red), the student-facing wording and the per-set rules (default: RIR 0 on the last set only, RIR 1 and RIR 2 on every set); coaches pick one from the exercise ⋯ menu, students see a badge plus a Workout Mode reminder on the applicable set, and free text stays in `notes`.
- Preserve food quantity units and calculate nutrition only from explicit, safely convertible quantities; never invent a default serving weight.
- Partition load history (last-load prefill and the load-progression drawer) by `workout_sets.periodization_week` (0..3, the week position), never by `periodization_key` (the week type); week 2 and week 3 keep separate histories. History belongs to the exercise, not to the workout day. Without periodization, use the exercise's latest sessions overall.
- Store posture assessments one row per session in `posture_assessments`, with photos only as private `student-media` paths (`<student_id>/posture-assessments/<id>/<view>`) resolved via signed URLs; suggestions come from the deterministic catalog and red flags block functional tests.
- Rank exercise alternatives deterministically using the professional's private confirmed-pair memory before library fallback; only explicit confirmation records learning and adds allowed alternatives, never automatic changes to prescriptions or student behavior, so suggestions remain supervised and isolated per professional.
