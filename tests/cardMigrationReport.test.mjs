import { strict as assert } from "node:assert";
import { test } from "node:test";
import { cardMigrationReport, migrationStatus } from "../src/utils/cardMigrationReport.ts";

const row = (source, conflict = null) => ({ source, target: "target", cards: ["001"], conflict });

test("statuses distinguish skipped, verified, failed and unattempted users", () => {
  const moved = new Set(["done"]);
  assert.equal(migrationStatus(row("blocked", "Target user not found"), moved, "failed"), "Skipped");
  assert.equal(migrationStatus(row("done"), moved, "failed"), "Verified");
  assert.equal(migrationStatus(row("failed"), moved, "failed"), "Failed");
  assert.equal(migrationStatus(row("later"), moved, "failed"), "Not attempted");
  assert.equal(migrationStatus(row("later"), moved, ""), "Ready");
});

test("report quotes values, preserves card strings, and includes CSV issues", () => {
  const original = { source: '=cmd("x")', target: "requested,name", cards: ["001", "a,b"], conflict: null };
  const resolved = { ...original, target: "actual" };
  const csv = cardMigrationReport("1", "2", [
    { original, resolved, status: "Failed", detail: 'Error "quoted"\nsecond line' },
  ], ["Record 4: missing card ID"]);
  assert.ok(csv.includes(`"'=cmd(""x"")","requested,name","actual","[""001"",""a,b""]","Failed","Error ""quoted""\nsecond line"`));
  assert.ok(csv.includes('"Invalid CSV record","Record 4: missing card ID"'));
  assert.ok(csv.endsWith("\r\n"));
});

test("report does not claim an unresolved user was matched", () => {
  const original = row("alice");
  const resolved = { ...original, conflict: "Target user not found" };
  const csv = cardMigrationReport("1", "2", [
    { original, resolved, status: "Skipped", detail: resolved.conflict },
  ], []);
  assert.ok(csv.includes('"alice","target","","[""001""]","Skipped","Target user not found"'));
});
