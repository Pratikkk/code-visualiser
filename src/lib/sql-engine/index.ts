// ---------------------------------------------------------------------------
// SQL engine: convert SQL to CompileResult for visualization.
// ---------------------------------------------------------------------------

import type { CompileResult } from "@/lib/interpreter";
import { executeSql } from "./executor";
import type { SqlRunResult } from "./types";

export function sqlToCompileResult(sql: string): { result: CompileResult; run: SqlRunResult } {
  const ddlMatch = sql.match(/CREATE\s+TABLE[\s\S]*?(?=\s*(?:INSERT|UPDATE|DELETE|SELECT|$))/i);
  const dmlMatch = sql.match(/(?:INSERT|UPDATE|DELETE|SELECT)[\s\S]*/i);
  const ddl = ddlMatch?.[0] ?? "";
  const dml = dmlMatch?.[0] ?? "";

  const run = executeSql(ddl, dml);

  const steps = run.steps.map((step, i) => ({
    id: String(i),
    nodeId: `sql-${i}`,
    desc: step.description,
    line: i + 1,
    vars: [],
    output: step.sql,
    edgeId: undefined,
  }));

  const flow = { nodes: new Map(), edges: new Map(), mainEndId: undefined };

  return { result: { steps, flow, parseError: null }, run };
}