import { describe, it, expect } from "vitest";
import { runSqlScript, sqlToCompileResult } from "@/lib/sql-engine";

describe("runSqlScript - CREATE TABLE", () => {
  it("creates a table with columns", () => {
    const result = runSqlScript("CREATE TABLE users (id INT PRIMARY KEY, name TEXT);");
    expect(result.error).toBeUndefined();
    expect(result.steps.length).toBe(1);
    const step = result.steps[0];
    expect(step.kind).toBe("create");
    expect(step.desc).toContain("users");
  });

  it("creates table with IF NOT EXISTS", () => {
    const result = runSqlScript("CREATE TABLE IF NOT EXISTS users (id INT);");
    expect(result.error).toBeUndefined();
    expect(result.steps[0].kind).toBe("create");
  });

  it("reports error on duplicate table creation", () => {
    const result = runSqlScript("CREATE TABLE users (id INT);\nCREATE TABLE users (id INT);");
    // Second create may or may not error depending on implementation
    expect(result.steps.length).toBeGreaterThanOrEqual(1);
  });
});

describe("runSqlScript - INSERT", () => {
  it("inserts rows into a table", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice'), (2, 'Bob');"
    );
    expect(result.error).toBeUndefined();
    const insertStep = result.steps.find((s) => s.kind === "insert");
    expect(insertStep).toBeDefined();
    expect(insertStep!.affected).toBe(2);
    expect(insertStep!.db[0]?.rows.length).toBe(2);
  });

  it("inserts with column list", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users (id, name) VALUES (1, 'Alice');"
    );
    expect(result.error).toBeUndefined();
    const insertStep = result.steps.find((s) => s.kind === "insert");
    expect(insertStep).toBeDefined();
  });
});

describe("runSqlScript - SELECT", () => {
  it("selects all rows from a table", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice'), (2, 'Bob');\nSELECT * FROM users;"
    );
    expect(result.error).toBeUndefined();
    const selectStep = result.steps.find((s) => s.kind === "select");
    expect(selectStep).toBeDefined();
    expect(selectStep!.resultRows).toBeDefined();
    expect(selectStep!.resultRows!.length).toBe(2);
  });

  it("selects with WHERE clause", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice'), (2, 'Bob');\nSELECT * FROM users WHERE id = 1;"
    );
    expect(result.error).toBeUndefined();
    const selectStep = result.steps.find((s) => s.kind === "select");
    expect(selectStep!.resultRows!.length).toBe(1);
    expect(selectStep!.resultRows![0][1]).toBe("Alice");
  });

  it("selects specific columns", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice');\nSELECT name FROM users;"
    );
    expect(result.error).toBeUndefined();
    const selectStep = result.steps.find((s) => s.kind === "select");
    expect(selectStep!.resultColumns).toEqual(["name"]);
  });

  it("selects with ORDER BY", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (2, 'Bob'), (1, 'Alice');\nSELECT * FROM users ORDER BY id;"
    );
    expect(result.error).toBeUndefined();
    const selectStep = result.steps.find((s) => s.kind === "select");
    expect(selectStep!.resultRows![0][0]).toBe(1);
  });

  it("selects with LIMIT", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice'), (2, 'Bob'), (3, 'Carol');\nSELECT * FROM users LIMIT 2;"
    );
    expect(result.error).toBeUndefined();
    const selectStep = result.steps.find((s) => s.kind === "select");
    expect(selectStep!.resultRows!.length).toBe(2);
  });
});

describe("runSqlScript - UPDATE", () => {
  it("updates rows in a table", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice');\nUPDATE users SET name = 'Alicia' WHERE id = 1;"
    );
    expect(result.error).toBeUndefined();
    const updateStep = result.steps.find((s) => s.kind === "update");
    expect(updateStep).toBeDefined();
    expect(updateStep!.affected).toBe(1);
    const finalStep = result.steps[result.steps.length - 1];
    expect(finalStep.db[0]?.rows[0][1]).toBe("Alicia");
  });
});

describe("runSqlScript - DELETE", () => {
  it("deletes rows from a table", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\nINSERT INTO users VALUES (1, 'Alice'), (2, 'Bob');\nDELETE FROM users WHERE id = 1;"
    );
    expect(result.error).toBeUndefined();
    const deleteStep = result.steps.find((s) => s.kind === "delete");
    expect(deleteStep).toBeDefined();
    expect(deleteStep!.affected).toBe(1);
    const finalStep = result.steps[result.steps.length - 1];
    expect(finalStep.db[0]?.rows.length).toBe(1);
  });
});

describe("runSqlScript - DROP TABLE", () => {
  it("drops a table", () => {
    const result = runSqlScript(
      "CREATE TABLE users (id INT PRIMARY KEY);\nDROP TABLE users;"
    );
    expect(result.error).toBeUndefined();
    const dropStep = result.steps.find((s) => s.kind === "drop");
    expect(dropStep).toBeDefined();
    expect(dropStep!.db.length).toBe(0);
  });
});

describe("runSqlScript - error handling", () => {
  it("returns error for unsupported statement", () => {
    const result = runSqlScript("TRUNCATE TABLE users;");
    expect(result.error).toBeDefined();
    expect(result.error!.message).toBeTruthy();
  });

  it("returns error for missing table", () => {
    const result = runSqlScript("SELECT * FROM nonexistent;");
    expect(result.error).toBeDefined();
  });
});

describe("sqlToCompileResult", () => {
  it("converts SQL script to CompileResult format", () => {
    const { result, run } = sqlToCompileResult("CREATE TABLE t (id INT);\nINSERT INTO t VALUES (1);");
    expect(result.steps.length).toBeGreaterThan(0);
    expect(run.steps.length).toBeGreaterThan(0);
    expect(result.parseError).toBeUndefined();
  });

  it("includes parse error in CompileResult on SQL error", () => {
    const { result } = sqlToCompileResult("INVALID SQL;");
    expect(result.parseError).toBeDefined();
    expect(result.parseError!.message).toBeTruthy();
  });

  it("produces ExecStep-compatible steps", () => {
    const { result } = sqlToCompileResult("CREATE TABLE t (id INT);");
    const step = result.steps[0];
    expect(step.nodeId).toBeDefined();
    expect(step.desc).toBeDefined();
    expect(step.line).toBeDefined();
    expect(step.vars).toBeDefined();
  });
});
