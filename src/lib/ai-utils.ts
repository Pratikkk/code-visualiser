// ---------------------------------------------------------------------------
// AI utility functions with no provider dependencies.
// Safe to import from any module in the AI layer without circular imports.
// ---------------------------------------------------------------------------

/**
 * Check if an error is an abort/timeout error
 */
export function isAbortLike(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (
    err.name === "AbortError" ||
    err.name === "APIUserAbortError" ||
    err.name === "APIConnectionTimeoutError"
  ) {
    return true;
  }
  if (/abort|timed out/i.test(err.message)) return true;
  const cause = (err as { cause?: unknown }).cause;
  return (
    cause instanceof Error &&
    (cause.name === "AbortError" || /abort|timed out/i.test(cause.message))
  );
}
