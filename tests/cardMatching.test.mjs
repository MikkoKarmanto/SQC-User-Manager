import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveCardMoves } from "../src/utils/cardMatching.ts";

const row = (source, target, conflict = null) => ({ source, target, cards: ["001"], conflict });
const user = (name, hasCards = false) => ({ name, hasCards });
const exact = { ignoreCase: false, ignoreDomain: false };

test("matching options apply to source and target even when CSV target exists exactly", () => {
  const rows = [row("mikko.karmanto@old.example", "Mikko.Karmanto")];
  const targets = [user("Mikko.Karmanto")];
  for (const options of [exact, { ...exact, ignoreCase: true }, { ...exact, ignoreDomain: true }]) {
    assert.match(resolveCardMoves(rows, targets, options)[0].conflict, /Source and target usernames differ/);
  }
  assert.equal(resolveCardMoves(rows, targets, { ignoreCase: true, ignoreDomain: true })[0].conflict, null);
  assert.equal(resolveCardMoves([row("alice", "alice")], [user("alice")], exact)[0].conflict, null);
});

test("case and domain options independently control automatic matching", () => {
  const domainRow = [row("teppo@email.com", "teppo@email.com")];
  assert.equal(resolveCardMoves(domainRow, [user("teppo")], { ...exact, ignoreDomain: true })[0].target, "teppo");
  assert.equal(resolveCardMoves(domainRow, [user("teppo")], exact)[0].conflict, "Target user not found");
  const caseRow = [row("Alice", "alice")];
  assert.match(resolveCardMoves(caseRow, [user("alice")], exact)[0].conflict, /differ/);
  assert.equal(resolveCardMoves(caseRow, [user("alice")], { ...exact, ignoreCase: true })[0].conflict, null);
});

test("ambiguous matches require an exact manual selection", () => {
  const targets = [user("teppo@one.com"), user("teppo@two.com")];
  const options = { ...exact, ignoreDomain: true };
  assert.match(resolveCardMoves([row("teppo@old.com", "teppo@old.com")], targets, options)[0].conflict, /Multiple target/);
  const selected = row("teppo@old.com", "teppo@two.com");
  assert.equal(resolveCardMoves([selected], targets, exact, new Map([[selected.source, selected.target]]))[0].conflict, null);
});

test("manual mappings do not bypass source validation, card conflicts or duplicate targets", () => {
  const targets = [user("alice"), user("bob", true)];
  assert.match(resolveCardMoves([row("a", "")], targets, exact)[0].conflict, /empty/);
  assert.match(resolveCardMoves([row("a", "bob")], targets, exact, new Map([["a", "bob"]]))[0].conflict, /already has cards/);
  assert.equal(resolveCardMoves([row("a", "alice", "Source cards differ from CSV")], targets, exact, new Map([["a", "alice"]]))[0].conflict, "Source cards differ from CSV");
  const manual = new Map([["a", "alice"], ["b", "alice"]]);
  const duplicate = resolveCardMoves([row("a", "alice"), row("b", "alice")], targets, exact, manual);
  assert.ok(duplicate.every((item) => item.conflict === "Multiple sources for this target"));
  const corrected = resolveCardMoves([row("a", "alice"), row("b", "missing")], targets, exact, manual);
  assert.equal(corrected[0].conflict, null);
  assert.match(resolveCardMoves([row("a", "alice")], targets, exact, new Map([["a", "another"]]))[0].conflict, /differ/);
});
