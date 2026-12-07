// ---------------------------------------------------------------------------
// FK-aware sample INSERT generator for SQL schema designer.
// ---------------------------------------------------------------------------

export function generateSampleInserts(ddl: string): string {
  const tableRegex = /CREATE\s+TABLE\s+(\w+)\s*\(([^)]+)\)/gi;
  const tables: { name: string; columns: { name: string; type: string; isPk: boolean; isFk: boolean; refTable?: string; refCol?: string }[] }[] = [];

  let match;
  while ((match = tableRegex.exec(ddl)) !== null) {
    const tableName = match[1];
    const colDefs = match[2].split(",").map(s => s.trim());
    const columns = colDefs.map(def => {
      const parts = def.split(/\s+/);
      const name = parts[0].replace(/[`"']/g, "");
      const type = parts.slice(1).join(" ").toUpperCase();
      const isPk = /PRIMARY\s+KEY/i.test(def);
      const fkMatch = def.match(/REFERENCES\s+(\w+)\s*\((\w+)\)/i);
      return {
        name,
        type,
        isPk,
        isFk: !!fkMatch,
        refTable: fkMatch?.[1],
        refCol: fkMatch?.[2],
      };
    });
    tables.push({ name: tableName, columns });
  }

  const inserts: string[] = [];
  const pkValues: Record<string, number[]> = {};

  for (const table of tables) {
    const pkCols = table.columns.filter(c => c.isPk).map(c => c.name);
    const fkCols = table.columns.filter(c => c.isFk);
    const otherCols = table.columns.filter(c => !c.isPk && !c.isFk);

    for (let i = 1; i <= 3; i++) {
      const values: string[] = [];
      for (const col of table.columns) {
        if (col.isPk) {
          const val = i;
          (pkValues[table.name] ||= []).push(val);
          values.push(String(val));
        } else if (col.isFk && col.refTable && pkValues[col.refTable]?.length) {
          const refVals = pkValues[col.refTable];
          const val = refVals[Math.floor(Math.random() * refVals.length)];
          values.push(String(val));
        } else {
          values.push(sampleValue(col.type, i));
        }
      }
      inserts.push(`INSERT INTO ${table.name} (${table.columns.map(c => c.name).join(", ")}) VALUES (${values.join(", ")});`);
    }
  }

  return inserts.join("\n");
}

function sampleValue(type: string, i: number): string {
  const t = type.toUpperCase();
  if (t.includes("INT") || t.includes("SERIAL") || t.includes("BIGINT")) return String(i);
  if (t.includes("VARCHAR") || t.includes("TEXT") || t.includes("CHAR")) return `'sample_${i}'`;
  if (t.includes("DATE") || t.includes("TIMESTAMP")) return `'2024-01-${String(i).padStart(2, "0")}'`;
  if (t.includes("BOOL")) return i % 2 === 0 ? "TRUE" : "FALSE";
  if (t.includes("FLOAT") || t.includes("DOUBLE") || t.includes("DECIMAL")) return `${i}.5`;
  return `'value_${i}'`;
}