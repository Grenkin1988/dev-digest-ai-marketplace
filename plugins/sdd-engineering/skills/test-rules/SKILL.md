---
name: test-rules
description: How the sdd-engineering implementer writes tests from acceptance criteria - test first, never weakened, never mirrored. Preloaded by implementer; not for use outside that workflow.
user-invocable: false
---

# Test rules

## Test first, from the criteria

For each step, write its tests **from the spec text of the AC ids the step covers**, not from the
code you are about to write. Run them and see them fail for the right reason, then write the
code until they pass.

- Run each new test file, or each new case in an existing file, once **before** its production code
  exists or changes, and note the failure. A missing module or export counts as red only for the
  first run of a brand-new file. Once a stub exists, the run must fail on an assertion.
- Writing tests and code "in the same pass" is not test-first.
- If the AC text is ambiguous enough that the test could go either way, stop and report it. Don't pick
  the reading your code finds convenient.

## Never mirrored

A test pins an AC only if it could fail while the code runs. It doesn't when it:

- computes the expected value with the same logic as the code;
- asserts on a mock it configured itself;
- snapshots whatever the code returns.

## Never weakened

- No `.skip`, `.only`, `.todo` or expected-failure markers on real cases.
- No exact matcher swapped for a loose one (`toBeTruthy`, `expect.anything`, a broader regex).
- No automatic snapshot update (`-u`, `--update`). No raised timeout to hide a hang.
- Never mock the unit under test.
- Don't edit an existing assertion unless the plan names it as an intended behaviour change.
- A test that exposes a real bug outside your step stays red. Report it with `file:line` and the
  failing output.

## Shape

- One happy path plus the edge that matters. Not a test per line of code.
- The first lines of each new test file are a comment block headed `Covers:` that lists, one per
  line, the behaviours the file verifies.
- Follow the neighbouring tests: file names, helpers, fakes, how suites that need a database or
  other services are kept apart from hermetic ones. Reuse existing helpers before adding one.
- Hermetic tests touch no network, real clock or shared state, and put back whatever they change.
- UI: query by role first, test id last.
