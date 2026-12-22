import type { CardMove, CardPreview } from "../services/safeqClient";

export type MatchOptions = {
  ignoreCase: boolean;
  ignoreDomain: boolean;
};

function matchKey(name: string, options: MatchOptions): string {
  const localPart = options.ignoreDomain ? name.split("@", 1)[0] : name;
  return options.ignoreCase ? localPart.toLowerCase() : localPart;
}

export function resolveCardMoves(
  rows: CardMove[],
  targets: CardPreview["targets"],
  options: MatchOptions,
  manualTargets: ReadonlyMap<string, string> = new Map(),
): CardMove[] {
  const index = new Map<string, CardPreview["targets"]>();
  for (const target of targets) {
    const key = matchKey(target.name, options);
    const matches = index.get(key) ?? [];
    matches.push(target);
    index.set(key, matches);
  }
  const resolved = rows.map((row) => {
    if (row.conflict) return row;
    if (!row.target.trim()) return { ...row, conflict: "Target username is empty" };
    const candidates = index.get(matchKey(row.target, options)) ?? [];
    const exact = candidates.find((candidate) => candidate.name === row.target);
    const matches = exact ? [exact] : candidates;
    if (matches.length === 0) return { ...row, conflict: "Target user not found" };
    if (matches.length > 1) return { ...row, conflict: "Multiple target users match; select an exact username or change matching options" };
    const target = matches[0];
    if (target.hasCards) return { ...row, target: target.name, conflict: "Target already has cards" };
    const manuallySelected = manualTargets.get(row.source) === target.name && row.target === target.name;
    if (!manuallySelected && matchKey(row.source, options) !== matchKey(target.name, options)) {
      return {
        ...row,
        target: target.name,
        conflict: "Source and target usernames differ; change matching options or manually select the target user",
      };
    }
    return { ...row, target: target.name };
  });
  const owners = new Map<string, number>();
  for (const row of resolved) {
    if (!row.conflict) owners.set(row.target, (owners.get(row.target) ?? 0) + 1);
  }
  return resolved.map((row) =>
    !row.conflict && (owners.get(row.target) ?? 0) > 1
      ? { ...row, conflict: "Multiple sources for this target" }
      : row,
  );
}
