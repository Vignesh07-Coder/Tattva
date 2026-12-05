# Quiz content

One JSON file per subject. Import with `apps/api/scripts/quiz-import.mjs`, which writes SQL to review and run.

- `exam`: `slug`, `title`, `institution`, `semester`.
- `questions`: `id` (unique in the file), `question`, `options`, `answer` (index), `explanation`, `explanationOrigin` (`source`, `ai` or `human`), `origin` (the material it came from).
- `quizzes`: `slug` (unique across all subjects), `title`, `unit` (number, or `null` for a full mock), `status` (`draft`, `published`, `archived`), `items` (question ids, or `[id, optionOrder]`).

To retire a quiz, set `status` to `archived` and import again. Do not delete it: attempts refer to it.

This repository is public. Add only material you have the right to publish.
