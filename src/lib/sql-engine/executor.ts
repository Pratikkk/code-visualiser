// ---------------------------------------------------------------------------
// In-browser SQL executor with step snapshots.
// ---------------------------------------------------------------------------

import type { SqlValue, TableSnapshot, SqlStep, SqlRunResult } from "./types";

type Row = Record<string, SqlValue>;
type Table = { columns: string[]; rows: Row[]; pk: string[]; fks: { col: string; refTable: string; refCol: string }[] };

function parseDDL(ddl: string): Map<string, Table> {
  const tables = new Map<string, Table>();
  const tableRegex = /CREATE\s+TABLE\s+(\w+)\s*\(([^)]+)\)/gi;
  let match;
  while ((match = tableRegex.exec(ddl)) !== null) {
    const name = match[1];
    const cols = match[2].split(",").map(s => s.trim());
    const table: Table = { columns: [], rows: [], pk: [], fks: [] };
    for (const col of cols) {
      const parts = col.split(/\s+/);
      const colName = parts[0].replace(/[`"']/g, "");
      const type = parts.slice(1).join(" ").toUpperCase();
      table.columns.push(colName);
      if (/PRIMARY\s+KEY/i.test(col)) table.pk.push(colName);
      const fkMatch = col.match(/REFERENCES\s+(\w+)\s*\((\w+)\)/i);
      if (fkMatch) table.fks.push({ col: colName, refTable: fkMatch[1], refCol: fkMatch[2] });
    }
    tables.set(name.toLowerCase(), table);
  }
  return tables;
}

function parseDML(dml: string): string[] {
  return dml.split(";").map(s => s.trim()).filter(s => s.length > 0);
}

function executeInsert(table: Table, columns: string[], values: SqlValue[]): void {
  const row: Row = {};
  for (let i = 0; i < columns.length; i++) row[columns[i]] = values[i];
  table.rows.push(row);
}

function executeSelect(table: Table, where?: (row: Row) => boolean): Row[] {
  return table.rows.filter(r => !where || where(r));
}

function executeUpdate(table: Table, set: Record<string, SqlValue>, where?: (row: Row) => boolean): number {
  let count = 0;
  for (const row of table.rows) {
    if (!where || where(row)) {
      Object.assign(row, set);
      count++;
    }
  }
  return count;
}

function executeDelete(table: Table, where?: (row: Row) => boolean): number {
  const before = table.rows.length;
  table.rows = table.rows.filter(r => !where || !where(r));
  return before - table.rows.length;
}

function snapshotTable(table: Table): TableSnapshot {
  return {
    name: "",
    columns: table.columns,
    rows: table.rows.map(r => table.columns.map(c => r[c])),
  };
}

export function executeSql(ddl: string, dml: string): SqlRunResult {
  const tables = parseDDL(ddl);
  const statements = parseDML(dml);
  const steps: SqlStep[] = [];
  const finalTables: TableSnapshot[] = [];

  for (const stmt of statements) {
    const upper = stmt.toUpperCase();
    if (upper.startsWith("INSERT")) {
      const match = stmt.match(/INSERT\s+INTO\s+(\w+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
      if (match) {
        const table = tables.get(match[1].toLowerCase());
        if (table) {
          const cols = match[2].split(",").map(s => s.trim());
          const vals = match[3].split(",").map(s => parseValue(s.trim()));
          executeInsert(table, cols, vals);
          steps.push({ sql: stmt, tables: [snapshotTable(table)], description: `Inserted into ${match[1]}` });
        }
      }
    } else if (upper.startsWith("SELECT")) {
      // Simplified SELECT - just snapshot all tables
      const snapshots = Array.from(tables.values()).map(t => snapshotTable(t));
      steps.push({ sql: stmt, tables: snapshots, description: "Selected data" });
    } else if (upper.startsWith("UPDATE")) {
      // Simplified UPDATE
      const match = stmt.match(/UPDATE\s+(\w+)\s+SET\s+([^ ]+)\s*=\s*([^ ]+)(?:\s+WHERE\s+(.+))?/i);
      if (match) {
        const table = tables.get(match[1].toLowerCase());
        if (table) {
          const col = match[2].trim();
          const val = parseValue(match[3].trim());
          executeUpdate(table, { [col]: val });
          steps.push({ sql: stmt, tables: [snapshotTable(table)], description: `Updated ${match[1]}` });
        }
      }
    } else if (upper.startsWith("DELETE")) {
      // Simplified DELETE
      const match = stmt.match(/DELETE\s+FROM\s+(\w+)(?:\s+WHERE\s+(.+))?/i);
      if (match) {
        const table = tables.get(match[1].toLowerCase());
        if (table) {
          executeDelete(table);
          steps.push({ sql: stmt, tables: [snapshotTable(table)], description: `Deleted from ${match[1]}` });
        }
      }
    }
  }

  for (const [name, table] of tables) {
    const snap = snapshotTable(table);
    snap.name = name;
    finalTables.push(snap);
  }

  return { tables: finalTables, steps };
}

function parseValue(s: string): SqlValue {
  const trimmed = s.trim();
  if (trimmed === "NULL") return null;
  if (trimmed === "TRUE") return true;
  if (trimmed === "FALSE") return false;
  if (/^\d+$/.test(trimmed)) return parseInt(trimmed, 10);
  if (/^\d*\.\d+$/.test(trimmed)) return parseFloat(trimmed);
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) return trimmed.slice(1, -1);
  return trimmed;
}