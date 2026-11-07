/** Build an ordered runtime catalog from one JSON file per content entry. */
export function loadOrderedJsonCatalog<T>(
  modules: Record<string, T>,
  ids: readonly string[],
  catalogName: string,
): Record<string, T> {
  const byId = new Map<string, T>();
  for (const [path, definition] of Object.entries(modules)) {
    const filename = path.split("/").pop() ?? path;
    if (!filename.endsWith(".json")) continue;
    const id = filename.slice(0, -".json".length);
    if (byId.has(id)) throw new Error(`Duplicate ${catalogName} file for "${id}".`);
    byId.set(id, definition);
  }

  const expected = new Set(ids);
  if (expected.size !== ids.length) throw new Error(`Duplicate ID in ${catalogName} index.`);
  const missing = ids.filter((id) => !byId.has(id));
  const unlisted = [...byId.keys()].filter((id) => !expected.has(id));
  if (missing.length || unlisted.length) {
    throw new Error(
      `Invalid ${catalogName} catalog. Missing files: ${missing.join(", ") || "none"}; ` +
      `unlisted files: ${unlisted.join(", ") || "none"}. Update the catalog index when adding content.`,
    );
  }

  return Object.fromEntries(ids.map((id) => [id, byId.get(id)!]));
}
