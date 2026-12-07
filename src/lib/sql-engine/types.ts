// ---------------------------------------------------------------------------
// SQL engine types.
// ---------------------------------------------------------------------------

export type SqlValue = string | number | boolean | null;

export interface TableSnapshot {
  name: string;
  columns: string[];
  rows: SqlValue[][];
}

export interface SqlStep {
  sql: string;
  tables: TableSnapshot[];
  description: string;
}

export interface SqlRunResult {
  tables: TableSnapshot[];
  steps: SqlStep[];
}