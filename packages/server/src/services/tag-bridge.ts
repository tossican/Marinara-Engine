// ──────────────────────────────────────────────
// Service: Tag Bridge
// Bi-directional sync between tag_assignments and legacy JSON tag arrays.
// ──────────────────────────────────────────────
import { eq } from "drizzle-orm";
import type { DB } from "../db/connection.js";
import { characters, personas, lorebooks, appSettings } from "../db/schema/index.js";
import { createTagsStorage, type TagCategory } from "./storage/tags.storage.js";
import { newId, now } from "../utils/id-generator.js";

// ── Helpers ──

/** Parse a legacy JSON tag array from a text column. */
function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((t): t is string => typeof t === "string").map((t) => t.trim()).filter(Boolean);
    }
  } catch {
    // Not valid JSON — return empty
  }
  return [];
}

/** Extract tags from a character's `data` JSON column. */
function extractCharacterTags(dataJson: string): string[] {
  try {
    const data = JSON.parse(dataJson);
    if (Array.isArray(data?.tags)) {
      return data.tags.filter((t: unknown): t is string => typeof t === "string").map((t: string) => t.trim()).filter(Boolean);
    }
  } catch {
    // Not valid JSON
  }
  return [];
}

// ── Migration ──

export interface MigrationResult {
  charactersProcessed: number;
  lorebooksProcessed: number;
  personasProcessed: number;
  definitionsCreated: number;
  assignmentsCreated: number;
}

/**
 * Scan all existing characters, lorebooks, and personas.
 * Create tag_definitions for every unique tag string (scoped by category).
 * Populate tag_assignments linking items to their definitions.
 * Sets the `tag_migration_completed` flag in app_settings.
 */
export async function migrateExistingTags(db: DB): Promise<MigrationResult> {
  const storage = createTagsStorage(db);
  const result: MigrationResult = {
    charactersProcessed: 0,
    lorebooksProcessed: 0,
    personasProcessed: 0,
    definitionsCreated: 0,
    assignmentsCreated: 0,
  };

  // Cache definitions by (category, name) to avoid duplicates
  const defCache = new Map<string, string>(); // key: `${category}::${lowercaseName}` → definitionId

  /** Get or create a tag definition, using the cache. */
  async function getOrCreateDefinition(category: TagCategory, name: string): Promise<string | null> {
    const key = `${category}::${name.toLowerCase()}`;
    const cached = defCache.get(key);
    if (cached) return cached;

    // Check DB
    const existing = await storage.getDefinitionByName(category, name);
    if (existing) {
      defCache.set(key, existing.id);
      return existing.id;
    }

    // Create new
    const created = await storage.createDefinition({ category, name });
    if (!created) return null;
    defCache.set(key, created.id);
    result.definitionsCreated++;
    return created.id;
  }

  /** Process an item's tags: ensure definitions + assignments exist. */
  async function processItem(
    category: TagCategory,
    itemType: string,
    itemId: string,
    tags: string[],
  ) {
    for (const tag of tags) {
      const defId = await getOrCreateDefinition(category, tag);
      if (!defId) continue;
      // Check if assignment already exists
      const existing = await storage.listAssignmentsForItem(itemType, itemId);
      if (!existing.some((a) => a.tagId === defId)) {
        await storage.assignTag(defId, itemType, itemId);
        result.assignmentsCreated++;
      }
    }
  }

  // ── Characters ──
  const allCharacters = await db.select({ id: characters.id, data: characters.data }).from(characters);
  for (const char of allCharacters) {
    const tags = extractCharacterTags(char.data);
    if (tags.length > 0) {
      await processItem("character", "character", char.id, tags);
    }
    result.charactersProcessed++;
  }

  // ── Lorebooks ──
  const allLorebooks = await db.select({ id: lorebooks.id, tags: lorebooks.tags }).from(lorebooks);
  for (const lb of allLorebooks) {
    const tags = parseTags(lb.tags);
    if (tags.length > 0) {
      await processItem("lorebook", "lorebook", lb.id, tags);
    }
    result.lorebooksProcessed++;
  }

  // ── Personas ──
  const allPersonas = await db.select({ id: personas.id, tags: personas.tags }).from(personas);
  for (const p of allPersonas) {
    const tags = parseTags(p.tags);
    if (tags.length > 0) {
      await processItem("character", "persona", p.id, tags);
    }
    result.personasProcessed++;
  }

  // ── Set migration flag ──
  const flagKey = "tag_migration_completed";
  const existingFlag = await db.select().from(appSettings).where(eq(appSettings.key, flagKey)).limit(1);
  const timestamp = now();
  if (existingFlag.length > 0) {
    await db.update(appSettings).set({ value: "true", updatedAt: timestamp }).where(eq(appSettings.key, flagKey));
  } else {
    await db.insert(appSettings).values({ key: flagKey, value: "true", updatedAt: timestamp });
  }

  return result;
}

// ── Migration Status ──

export async function getMigrationStatus(db: DB): Promise<{ completed: boolean; timestamp: string | null }> {
  const flagKey = "tag_migration_completed";
  const rows = await db.select().from(appSettings).where(eq(appSettings.key, flagKey)).limit(1);
  const row = rows[0];
  if (row) {
    return { completed: row.value === "true", timestamp: row.updatedAt };
  }
  return { completed: false, timestamp: null };
}

/** Reset the migration flag so migrateExistingTags can run again. */
export async function resetMigrationFlag(db: DB): Promise<void> {
  const flagKey = "tag_migration_completed";
  const timestamp = now();
  const existing = await db.select().from(appSettings).where(eq(appSettings.key, flagKey)).limit(1);
  if (existing.length > 0) {
    await db.update(appSettings).set({ value: "false", updatedAt: timestamp }).where(eq(appSettings.key, flagKey));
  } else {
    await db.insert(appSettings).values({ key: flagKey, value: "false", updatedAt: timestamp });
  }
}

// ── Sync (write bridge: legacy → tag_assignments) ──

/**
 * Reconcile an item's legacy tag array with its tag_assignments.
 * Adds new assignments for tags not yet tracked, removes stale ones.
 * Creates tag_definitions for any new tag names.
 */
export async function syncItemTags(
  db: DB,
  category: TagCategory,
  itemType: string,
  itemId: string,
  legacyTags: string[],
): Promise<void> {
  const storage = createTagsStorage(db);

  // Get current assignments for this item
  const currentAssignments = await storage.listAssignmentsForItem(itemType, itemId);
  const currentTagIds = new Set(currentAssignments.map((a) => a.tagId));

  // Resolve or create definitions for all legacy tags
  const desiredTagIds = new Set<string>();
  for (const tagName of legacyTags) {
    const trimmed = tagName.trim();
    if (!trimmed) continue;

    let def = await storage.getDefinitionByName(category, trimmed);
    if (!def) {
      def = await storage.createDefinition({ category, name: trimmed });
    }
    if (!def) continue;
    desiredTagIds.add(def.id);
  }

  // Add missing assignments
  for (const tagId of desiredTagIds) {
    if (!currentTagIds.has(tagId)) {
      await storage.assignTag(tagId, itemType, itemId);
    }
  }

  // Remove stale assignments (assigned to this item but not in legacy tags)
  for (const assignment of currentAssignments) {
    if (!desiredTagIds.has(assignment.tagId)) {
      await storage.unassignTag(assignment.tagId, itemType, itemId);
    }
  }
}

// ── Strip Ignored Tags (import pipeline) ──

/**
 * Filter out tags that are marked as ignored (isIgnored = true) in the tag definitions.
 * Returns the filtered tag array.
 */
export async function stripIgnoredTags(
  db: DB,
  category: TagCategory,
  tags: string[],
): Promise<string[]> {
  const storage = createTagsStorage(db);
  const allDefs = await storage.listDefinitions(category);
  const ignoredNames = new Set<string>();

  for (const def of allDefs) {
    if (def.isIgnored === true) {
      ignoredNames.add(def.name.toLowerCase());
      // Also check aliases — if an alias points to an ignored tag, strip it too
      if (def.aliasedTo) {
        const target = await storage.getDefinition(def.aliasedTo);
        if (target && target.isIgnored === true) {
          ignoredNames.add(def.name.toLowerCase());
        }
      }
    }
  }

  // Resolve aliases: if a tag aliases to an ignored tag, strip it
  for (const def of allDefs) {
    if (def.aliasedTo && !ignoredNames.has(def.name.toLowerCase())) {
      const target = await storage.getDefinition(def.aliasedTo);
      if (target && ignoredNames.has(target.name.toLowerCase())) {
        ignoredNames.add(def.name.toLowerCase());
      }
    }
  }

  return tags.filter((t) => !ignoredNames.has(t.trim().toLowerCase()));
}

// ── Remove Tag from Legacy Arrays (reverse bridge) ──

/**
 * Remove a tag name from all items' legacy tag arrays.
 * Called before deleting a tag definition to keep legacy data in sync.
 */
export async function removeTagFromLegacyArrays(
  db: DB,
  tagName: string,
  assignments: { itemType: string; itemId: string }[],
): Promise<void> {
  const normalizedName = tagName.trim().toLowerCase();

  for (const assignment of assignments) {
    const { itemType, itemId } = assignment;

    if (itemType === "character") {
      // Character tags are in the `data` JSON column as data.tags
      const rows = await db.select({ data: characters.data }).from(characters).where(eq(characters.id, itemId)).limit(1);
      const row = rows[0];
      if (!row) continue;

      try {
        const data = JSON.parse(row.data);
        if (Array.isArray(data?.tags)) {
          data.tags = data.tags.filter((t: string) => t.trim().toLowerCase() !== normalizedName);
          await db.update(characters).set({ data: JSON.stringify(data) }).where(eq(characters.id, itemId));
        }
      } catch { /* ignore parse errors */ }
    } else if (itemType === "lorebook") {
      // Lorebook tags are in the `tags` text column (JSON array)
      const rows = await db.select({ tags: lorebooks.tags }).from(lorebooks).where(eq(lorebooks.id, itemId)).limit(1);
      const row = rows[0];
      if (!row) continue;

      const tags = parseTags(row.tags);
      const filtered = tags.filter((t) => t.trim().toLowerCase() !== normalizedName);
      if (filtered.length !== tags.length) {
        await db.update(lorebooks).set({ tags: JSON.stringify(filtered) }).where(eq(lorebooks.id, itemId));
      }
    } else if (itemType === "persona") {
      // Persona tags are in the `tags` text column (JSON array)
      const rows = await db.select({ tags: personas.tags }).from(personas).where(eq(personas.id, itemId)).limit(1);
      const row = rows[0];
      if (!row) continue;

      const tags = parseTags(row.tags);
      const filtered = tags.filter((t) => t.trim().toLowerCase() !== normalizedName);
      if (filtered.length !== tags.length) {
        await db.update(personas).set({ tags: JSON.stringify(filtered) }).where(eq(personas.id, itemId));
      }
    }
    // Other item types (chat, background, preset, connection) don't have legacy tag arrays yet
  }
}


export async function renameTagInLegacyArrays(
  db: DB,
  oldName: string,
  newName: string,
  assignments: { itemType: string; itemId: string }[],
): Promise<void> {
  const normalizedOld = oldName.trim().toLowerCase();
  const trimmedNew = newName.trim();

  for (const assignment of assignments) {
    const { itemType, itemId } = assignment;

    if (itemType === "character") {
      const rows = await db.select({ data: characters.data }).from(characters).where(eq(characters.id, itemId)).limit(1);
      const row = rows[0];
      if (!row) continue;

      try {
        const data = JSON.parse(row.data);
        if (Array.isArray(data?.tags)) {
          data.tags = data.tags.map((t: string) => t.trim().toLowerCase() === normalizedOld ? trimmedNew : t);
          await db.update(characters).set({ data: JSON.stringify(data) }).where(eq(characters.id, itemId));
        }
      } catch { /* ignore parse errors */ }
    } else if (itemType === "lorebook") {
      const rows = await db.select({ tags: lorebooks.tags }).from(lorebooks).where(eq(lorebooks.id, itemId)).limit(1);
      const row = rows[0];
      if (!row) continue;

      const tags = parseTags(row.tags);
      const renamed = tags.map((t) => t.trim().toLowerCase() === normalizedOld ? trimmedNew : t);
      await db.update(lorebooks).set({ tags: JSON.stringify(renamed) }).where(eq(lorebooks.id, itemId));
    } else if (itemType === "persona") {
      const rows = await db.select({ tags: personas.tags }).from(personas).where(eq(personas.id, itemId)).limit(1);
      const row = rows[0];
      if (!row) continue;

      const tags = parseTags(row.tags);
      const renamed = tags.map((t) => t.trim().toLowerCase() === normalizedOld ? trimmedNew : t);
      await db.update(personas).set({ tags: JSON.stringify(renamed) }).where(eq(personas.id, itemId));
    }
  }
}
