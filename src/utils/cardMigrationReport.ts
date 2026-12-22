import type { CardMove } from "../services/safeqClient";

export type MigrationStatus = "Ready" | "Skipped" | "Verified" | "Failed" | "Not attempted";

export type MigrationReportRow = {
  original: CardMove;
  resolved: CardMove;
  status: MigrationStatus;
  detail: string;
};

export function migrationStatus(
  row: CardMove,
  moved: ReadonlySet<string>,
  failed: string,
): MigrationStatus {
  if (row.conflict) return "Skipped";
  if (moved.has(row.source)) return "Verified";
  if (failed === row.source) return "Failed";
  return failed ? "Not attempted" : "Ready";
}

function csvCell(value: string): string {
  const safe = /^[\t\r\n]|^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function cardMigrationReport(
  sourceId: string,
  targetId: string,
  rows: MigrationReportRow[],
  issues: string[],
): string {
  const records = [
    ["SourceProviderID", "TargetProviderID", "SourceUsername", "TargetUsername", "MatchedTargetUsername", "CardIDs", "Status", "Details"],
    ...rows.map(({ original, resolved, status, detail }) => [
      sourceId,
      targetId,
      original.source,
      original.target,
      resolved.conflict ? "" : resolved.target,
      JSON.stringify(original.cards),
      status,
      detail,
    ]),
    ...issues.map((issue) => [sourceId, targetId, "", "", "", "", "Invalid CSV record", issue]),
  ];
  return records.map((record) => record.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
