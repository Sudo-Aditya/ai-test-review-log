# Review rubric

Every test in the generated suite gets exactly one outcome. The question is never "does this test pass?" — it is "if this test passes, what does that tell me about the product?"

## Keep

The test earns its place unchanged when all of these hold:

1. It checks a behavior stated in the feature spec.
2. It exercises the real application — real UI and real API — with no mocks replacing the system under test.
3. It uses accessible locators (roles, labels, text a user could actually see) instead of CSS classes or DOM structure.
4. It is deterministic: web-first assertions only, no fixed sleeps, no screenshot baselines.
5. It asserts outcomes from the contract (including exact wording only where the spec makes wording contractual).

Small additions that follow the shared error contract (for example also checking `role="alert"`) are allowed without a rewrite.

## Rewrite

The intent is worth keeping, but the implementation would mislead:

- It mocks the API it claims to test, or fakes state the server already seeds.
- It relies on a fixed sleep, a guessed CSS selector, or a screenshot baseline.
- It asserts exact copy that the spec leaves non-contractual.
- Its expectation contradicts the spec, or stops short of the rule it names.
- It covers the right area but misses the important state or boundary.

A rewrite keeps the behavior under test and replaces the mechanics. Note what changed and why.

## Delete

No amount of editing saves the test:

- Duplicate coverage of another test with only fixture data changed.
- A feature, button, or global that does not exist (hallucinated scope).
- Implementation details the spec explicitly excludes: styling, colors, layouts, internal state.
- Visual contracts that aren't requirements (pixel screenshots).

## Add (reviewer-written gaps)

After classifying the raw suite, map every rule in the spec to at least one final test. Any rule or state with no owner becomes a new test written by the reviewer, marked `M# added` in its title and listed in the review log.

## Rules for the final suite

- Every test maps back to exactly one raw test ID (`Gnn kept` / `Gnn rewritten`) or is marked `M# added`.
- No test in `tests/` uses `page.route`, arbitrary `waitForTimeout`, CSS class selectors, or screenshot snapshots.
- A test title describes the behavior, not the implementation.
