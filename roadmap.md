# Roadmap

- [x] Let the coach direct which food groups (for example fat) appear in each meal option; the student's card and macro totals follow the chosen option.
- [x] Show a "what changed" notice with a short silent captioned video, then ask on the student's 2nd entry whether the update made things easier or harder (answers in Admin > Novidades; SQL 0018 runs after publishing).

- [x] Remove the guideline visibility switch; place the reading alert only on the student's home cards and centralize training guidelines in Diretrizes & Suplementação.

- [x] Add private confirmed-choice memory, personal alternative ranking, and suggestion replacement without automatic prescription changes.
- [x] Test confirmation-only learning, persistence, and access denial; verify the real popover with live library and private memory on a temporary professional account (isolated editor, not an existing student's protocol).

- [x] Remove the 5x5 quick preset, move alternatives between photo and name, and verify an automatic suggestion trial with explicit approval (19 tests; isolated desktop/mobile editor with real library, not the account-gated dashboard).

- [x] Isolate unpublished protocol drafts from student-readable data.
- [x] Add atomic publishing, revision conflicts, and version metadata.
- [x] Serialize autosave and expose clear save/conflict states.
- [x] Stabilize exercise identities and periodization overrides.
- [x] Preserve nutrition precision and reject invented serving conversions.
- [x] Validate publication and cover critical behavior with focused tests.
- [x] Separate active-phase load suggestions and history while retaining all-phase behavior without periodization.
- [x] Test phase queries, workout reference, and history controls.
- [x] Per-week load history: each set stores `periodization_week`, each set prefills from the same set of the last session in that week, and a progression drawer lists current exercises with removed ones kept in red.- [x] Detalhes do aluno: aba Engajamento, configuração dentro do histórico de check-ins, histórico de alterações dentro do protocolo

- [x] Add per-exercise RIR flags (RIR 2 green, RIR 1 orange, RIR 0 red) with a choice of last set or all sets: coach picks from the exercise ⋯ menu or the row badge, student sees a colored badge with a plain explanation and a Workout Mode reminder on the applicable set; no SQL (fields inside the protocol payload).
- [x] Standardize cadence: Força 2010 / Moderada-Técnica 3110 / Metabólica 1010 as the periodization defaults and as named coach shortcuts (with or without periodization), and for the student a tappable cadence number (and the ⓘ) that opens a small balloon with a short "Como executar" summary and a collapsed "Ver explicação completa" (the exercise box never changes size; the note is shown only inside the balloon, in the coach shortcuts and in the field tooltip); no SQL.
