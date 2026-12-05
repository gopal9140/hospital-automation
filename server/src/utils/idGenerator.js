/**
 * Generates sequential human-readable hospital identifiers such as HMS-2026-0001.
 */
export async function generateNextSequenceCode(connection, table, prefix) {
  const year = new Date().getFullYear();
  const [[row]] = await connection.query(`SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM \`${table}\``);
  const padded = String(row.nextId).padStart(4, '0');
  return `${prefix}-${year}-${padded}`;
}
