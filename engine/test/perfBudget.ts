/**
 * Wall-clock limits for the timing tests. Other processes and vitest's parallel workers can slow a run
 * well past a budget without any change to the code, and a gate that fails for that teaches everyone to
 * ignore it. So the budget as written is asserted only with PERF_STRICT=1, on an idle machine. Otherwise
 * the limit is LOAD_ALLOWANCE times the budget: load alone does not reach it, but a change that makes
 * the engine several times slower still fails.
 */
export const PERF_STRICT = process.env.PERF_STRICT === '1';
export const LOAD_ALLOWANCE = 4;

export const limitMs = (budgetMs: number) => (PERF_STRICT ? budgetMs : budgetMs * LOAD_ALLOWANCE);

/** For the test's log line: the budget, and the limit this run asserts. */
export const limitNote = (budgetMs: number) => (PERF_STRICT ? `budget ${budgetMs} ms (PERF_STRICT)` : `budget ${budgetMs} ms, limit ${limitMs(budgetMs)} ms under load; PERF_STRICT=1 asserts the budget`);

/**
 * For the tests that take seconds (fuzz sweeps, warm-up and timing loops). Under load they pass vitest's
 * 5 s default timeout without any fault, so they get this instead. It still stops a real hang.
 */
export const SLOW_TEST_TIMEOUT_MS = 30_000;
