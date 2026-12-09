import { describe, it, expect } from "vitest";
import { isAbortLike } from "@/lib/ai-utils";

describe("isAbortLike", () => {
  it("returns true for AbortError by name", () => {
    const err = new Error("aborted");
    (err as any).name = "AbortError";
    expect(isAbortLike(err)).toBe(true);
  });

  it("returns true for APIUserAbortError by name", () => {
    const err = new Error("user aborted");
    (err as any).name = "APIUserAbortError";
    expect(isAbortLike(err)).toBe(true);
  });

  it("returns true for APIConnectionTimeoutError by name", () => {
    const err = new Error("connection timed out");
    (err as any).name = "APIConnectionTimeoutError";
    expect(isAbortLike(err)).toBe(true);
  });

  it("returns true when message contains 'abort'", () => {
    const err = new Error("request was aborted by user");
    expect(isAbortLike(err)).toBe(true);
  });

  it("returns true when message contains 'timed out'", () => {
    const err = new Error("the request timed out");
    expect(isAbortLike(err)).toBe(true);
  });

  it("returns true when cause is an AbortError", () => {
    const cause = new Error("wrapped abort");
    (cause as any).name = "AbortError";
    const err = new Error("wrapped", { cause });
    expect(isAbortLike(err)).toBe(true);
  });

  it("returns false for regular errors", () => {
    const err = new Error("something went wrong");
    expect(isAbortLike(err)).toBe(false);
  });

  it("returns false for non-Error values", () => {
    expect(isAbortLike(null)).toBe(false);
    expect(isAbortLike("string")).toBe(false);
    expect(isAbortLike(42)).toBe(false);
    expect(isAbortLike({})).toBe(false);
  });
});
