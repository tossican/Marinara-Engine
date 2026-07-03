// ──────────────────────────────────────────────
// Routes: Tag Manager
// ──────────────────────────────────────────────
import type { FastifyInstance } from "fastify";
import { createTagsStorage } from "../services/storage/tags.storage.js";
import { migrateExistingTags, getMigrationStatus, resetMigrationFlag, removeTagFromLegacyArrays, renameTagInLegacyArrays } from "../services/tag-bridge.js";

const VALID_CATEGORIES = ["character", "lorebook", "chat", "background", "preset", "connection"] as const;
type ValidCategory = (typeof VALID_CATEGORIES)[number];

function isValidCategory(value: string): value is ValidCategory {
  return (VALID_CATEGORIES as readonly string[]).includes(value);
}

export async function tagsRoutes(app: FastifyInstance) {
  const storage = createTagsStorage(app.db);




  // ═══════════════════════════════════════════════
  // Tag Definitions
  // ═══════════════════════════════════════════════

  // ── List all tag definitions (optionally filtered by category) ──
  app.get("/definitions", async (req, reply) => {
    const category = (req.query as Record<string, string>).category;
    if (category && !isValidCategory(category)) {
      return reply.status(400).send({ error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(", ")}` });
    }
    const definitions = await storage.listDefinitions(category);
    return reply.send(definitions);
  });

  // ── Get a single tag definition ──
  app.get<{ Params: { id: string } }>("/definitions/:id", async (req, reply) => {
    const def = await storage.getDefinition(req.params.id);
    if (!def) return reply.status(404).send({ error: "Tag definition not found" });
    return reply.send(def);
  });

  // ── Create a tag definition ──
  app.post<{
    Body: { category: string; name: string; description?: string; folderId?: string | null };
  }>("/definitions", async (req, reply) => {
    const { category, name, description, folderId } = req.body;
    if (!category || !isValidCategory(category)) {
      return reply.status(400).send({ error: `Valid category required. Must be one of: ${VALID_CATEGORIES.join(", ")}` });
    }
    if (!name?.trim()) return reply.status(400).send({ error: "Name is required" });

    // Check for duplicate name within category
    const existing = await storage.getDefinitionByName(category, name.trim());
    if (existing) return reply.status(409).send({ error: `Tag "${name.trim()}" already exists in ${category}` });

    const def = await storage.createDefinition({
      category,
      name: name.trim(),
      description: description?.trim() || undefined,
      folderId: folderId ?? null,
    });
    if (!def) return reply.status(500).send({ error: "Failed to create tag definition" });
    return reply.send(def);
  });

  // ── Update a tag definition ──
  app.patch<{
    Params: { id: string };
    Body: Partial<{
      name: string;
      description: string;
      folderId: string | null;
      order: number;
      fgColor: string | null;
      bgColor: string | null;
      borderColor: string | null;
      isIgnored: boolean;
    }>;
  }>("/definitions/:id", async (req, reply) => {
    const existing = await storage.getDefinition(req.params.id);
    if (!existing) return reply.status(404).send({ error: "Tag definition not found" });

    // If renaming, check for duplicate and sync legacy arrays
    if (req.body.name && req.body.name.trim() !== existing.name) {
      const dupCheck = await storage.getDefinitionByName(existing.category, req.body.name.trim());
      if (dupCheck && dupCheck.id !== req.params.id) {
        return reply.status(409).send({ error: `Tag "${req.body.name.trim()}" already exists in ${existing.category}` });
      }
      // Rename tag in legacy tag arrays on cards
      const assignments = await storage.listAssignments(req.params.id);
      await renameTagInLegacyArrays(app.db, existing.name, req.body.name.trim(), assignments);
    }

    const { isIgnored, ...rest } = req.body;
    const def = await storage.updateDefinition(req.params.id, {
      ...rest,
      ...(isIgnored !== undefined && { isIgnored: isIgnored }),
    });
    if (!def) return reply.status(500).send({ error: "Failed to update tag definition" });
    return reply.send(def);
  });

  // ── Delete a tag definition ──
  app.delete<{ Params: { id: string } }>("/definitions/:id", async (req, reply) => {
    const existing = await storage.getDefinition(req.params.id);
    if (!existing) return reply.status(404).send({ error: "Tag definition not found" });
    // Remove tag from all items' legacy tag arrays before deleting
    const assignments = await storage.listAssignments(req.params.id);
    await removeTagFromLegacyArrays(app.db, existing.name, assignments);
    await storage.deleteDefinition(req.params.id);
    return reply.send({ ok: true });
  });

  // ── Reorder tag definitions ──
  app.post<{ Body: { orderedIds: string[] } }>("/definitions/reorder", async (req, reply) => {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) return reply.status(400).send({ error: "orderedIds must be an array" });
    await storage.reorderDefinitions(orderedIds);
    return reply.send({ ok: true });
  });

  // ═══════════════════════════════════════════════
  // Tag Folders
  // ═══════════════════════════════════════════════

  // ── List all tag folders (optionally filtered by category) ──
  app.get("/folders", async (req, reply) => {
    const category = (req.query as Record<string, string>).category;
    if (category && !isValidCategory(category)) {
      return reply.status(400).send({ error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(", ")}` });
    }
    const folders = await storage.listFolders(category);
    return reply.send(folders);
  });

  // ── Create a tag folder ──
  app.post<{
    Body: { category: string; name: string; parentFolderId?: string | null };
  }>("/folders", async (req, reply) => {
    const { category, name, parentFolderId } = req.body;
    if (!category || !isValidCategory(category)) {
      return reply.status(400).send({ error: `Valid category required. Must be one of: ${VALID_CATEGORIES.join(", ")}` });
    }
    if (!name?.trim()) return reply.status(400).send({ error: "Name is required" });

    // Validate parent folder exists if specified
    if (parentFolderId) {
      const parent = await storage.getFolder(parentFolderId);
      if (!parent) return reply.status(404).send({ error: "Parent folder not found" });
      if (parent.category !== category) {
        return reply.status(400).send({ error: "Parent folder must be in the same category" });
      }
    }

    const folder = await storage.createFolder({ category, name: name.trim(), parentFolderId: parentFolderId ?? null });
    if (!folder) return reply.status(500).send({ error: "Failed to create folder" });
    return reply.send(folder);
  });

  // ── Update a tag folder ──
  app.patch<{
    Params: { id: string };
    Body: Partial<{
      name: string;
      parentFolderId: string | null;
      order: number;
      fgColor: string | null;
      bgColor: string | null;
      borderColor: string | null;
    }>;
  }>("/folders/:id", async (req, reply) => {
    const existing = await storage.getFolder(req.params.id);
    if (!existing) return reply.status(404).send({ error: "Folder not found" });

    // Validate parent folder if changing
    if (req.body.parentFolderId !== undefined && req.body.parentFolderId) {
      if (req.body.parentFolderId === req.params.id) {
        return reply.status(400).send({ error: "Cannot move folder into itself" });
      }
      const parent = await storage.getFolder(req.body.parentFolderId);
      if (!parent) return reply.status(404).send({ error: "Parent folder not found" });
      if (parent.category !== existing.category) {
        return reply.status(400).send({ error: "Parent folder must be in the same category" });
      }
      // TODO: cycle detection (canReparentFolder from shared utils)
    }

    const folder = await storage.updateFolder(req.params.id, req.body);
    if (!folder) return reply.status(500).send({ error: "Failed to update folder" });
    return reply.send(folder);
  });

  // ── Delete a tag folder (children move to parent) ──
  app.delete<{ Params: { id: string } }>("/folders/:id", async (req, reply) => {
    const existing = await storage.getFolder(req.params.id);
    if (!existing) return reply.status(404).send({ error: "Folder not found" });
    await storage.deleteFolder(req.params.id);
    return reply.send({ ok: true });
  });

  // ── Reorder tag folders ──
  app.post<{ Body: { orderedIds: string[] } }>("/folders/reorder", async (req, reply) => {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) return reply.status(400).send({ error: "orderedIds must be an array" });
    await storage.reorderFolders(orderedIds);
    return reply.send({ ok: true });
  });

  // ═══════════════════════════════════════════════
  // Tag Assignments
  // ═══════════════════════════════════════════════

  // ── List assignments for a tag ──
  app.get<{ Params: { tagId: string } }>("/assignments/:tagId", async (req, reply) => {
    const tag = await storage.getDefinition(req.params.tagId);
    if (!tag) return reply.status(404).send({ error: "Tag definition not found" });
    const assignments = await storage.listAssignments(req.params.tagId);
    return reply.send(assignments);
  });

  // ── List assignments for an item ──
  app.get<{ Params: { itemType: string; itemId: string } }>("/assignments/:itemType/:itemId", async (req, reply) => {
    const assignments = await storage.listAssignmentsForItem(req.params.itemType, req.params.itemId);
    return reply.send(assignments);
  });

  // ── Assign a tag to an item ──
  app.post<{ Body: { tagId: string; itemType: string; itemId: string } }>("/assignments", async (req, reply) => {
    const { tagId, itemType, itemId } = req.body;
    if (!tagId || !itemType || !itemId) {
      return reply.status(400).send({ error: "tagId, itemType, and itemId are required" });
    }
    const tag = await storage.getDefinition(tagId);
    if (!tag) return reply.status(404).send({ error: "Tag definition not found" });
    await storage.assignTag(tagId, itemType, itemId);
    return reply.send({ ok: true });
  });

  // ── Unassign a tag from an item ──
  app.delete<{ Params: { tagId: string; itemType: string; itemId: string } }>(
    "/assignments/:tagId/:itemType/:itemId",
    async (req, reply) => {
      await storage.unassignTag(req.params.tagId, req.params.itemType, req.params.itemId);
      return reply.send({ ok: true });
    },
  );

  // ═══════════════════════════════════════════════
  // Merge / Alias Operations
  // ═══════════════════════════════════════════════

  // ── Merge: reassign all items from old tag to new tag ──
  app.post<{ Body: { oldTagId: string; newTagId: string; makeAlias: boolean } }>(
    "/merge",
    async (req, reply) => {
      const { oldTagId, newTagId, makeAlias } = req.body;
      if (!oldTagId || !newTagId) {
        return reply.status(400).send({ error: "oldTagId and newTagId are required" });
      }
      if (oldTagId === newTagId) {
        return reply.status(400).send({ error: "Cannot merge a tag into itself" });
      }

      const oldTag = await storage.getDefinition(oldTagId);
      const newTag = await storage.getDefinition(newTagId);
      if (!oldTag) return reply.status(404).send({ error: "Source tag not found" });
      if (!newTag) return reply.status(404).send({ error: "Target tag not found" });
      if (oldTag.category !== newTag.category) {
        return reply.status(400).send({ error: "Cannot merge tags across categories" });
      }

      // Get affected items before merging (for response)
      const affectedItems = await storage.listAssignments(oldTagId);

      // Reassign all items
      await storage.reassignAll(oldTagId, newTagId);

      if (makeAlias) {
        // Retain the old tag's DB row, set aliasedTo
        await storage.setAlias(oldTagId, newTagId);
      } else {
        // Delete the old tag entirely
        await storage.deleteDefinition(oldTagId);
      }

      return reply.send({
        ok: true,
        affectedCount: affectedItems.length,
        makeAlias,
      });
    },
  );

  // ── Update alias on a tag ──
  app.patch<{ Params: { id: string }; Body: { aliasedTo: string | null } }>(
    "/definitions/:id/alias",
    async (req, reply) => {
      const existing = await storage.getDefinition(req.params.id);
      if (!existing) return reply.status(404).send({ error: "Tag definition not found" });

      if (req.params.id === req.body.aliasedTo) {
        return reply.status(400).send({ error: "Cannot alias a tag to itself" });
      }

      // Validate target tag exists if not null
      if (req.body.aliasedTo) {
        const target = await storage.getDefinition(req.body.aliasedTo);
        if (!target) return reply.status(404).send({ error: "Target tag not found" });
        if (target.category !== existing.category) {
          return reply.status(400).send({ error: "Cannot alias across categories" });
        }
      }

      const def = await storage.setAlias(req.params.id, req.body.aliasedTo);
      if (!def) return reply.status(500).send({ error: "Failed to update alias" });
      return reply.send(def);
    },
  );

  // ═══════════════════════════════════════════════
  // "Ignored on Import" Operations
  // ═══════════════════════════════════════════════

  // ── Move a tag to/from the Ignored folder (sets is_ignored flag) ──
  app.post<{ Params: { id: string }; Body: { ignored: boolean } }>(
    "/definitions/:id/ignore",
    async (req, reply) => {
      const existing = await storage.getDefinition(req.params.id);
      if (!existing) return reply.status(404).send({ error: "Tag definition not found" });

      const def = await storage.updateDefinition(req.params.id, {
        isIgnored: req.body.ignored,
      });
      if (!def) return reply.status(500).send({ error: "Failed to update tag" });
      return reply.send(def);
    },
  );

  // ── Delete a tag and optionally add to ignore list ──
  app.post<{
    Params: { id: string };
    Body: { addToIgnoreList: boolean };
  }>("/definitions/:id/delete", async (req, reply) => {
    const existing = await storage.getDefinition(req.params.id);
    if (!existing) return reply.status(404).send({ error: "Tag definition not found" });

    // Get affected items before deletion
    const affectedItems = await storage.listAssignments(req.params.id);

    // Remove tag from all items' legacy tag arrays
    await removeTagFromLegacyArrays(app.db, existing.name, affectedItems);

    // Remove all assignments from items
    await storage.removeAssignmentsFromTag(req.params.id);

    if (req.body.addToIgnoreList) {
      // Move to ignored folder instead of deleting
      const def = await storage.updateDefinition(req.params.id, {
        isIgnored: true,
        folderId: null,
      });
      if (!def) return reply.status(500).send({ error: "Failed to move tag to ignore list" });
      return reply.send({ ok: true, affectedCount: affectedItems.length, ignored: true });
    } else {
      // Delete entirely
      await storage.deleteDefinition(req.params.id);
      return reply.send({ ok: true, affectedCount: affectedItems.length, ignored: false });
    }
  });

  // ═══════════════════════════════════════════════
  // Alias Queries
  // ═══════════════════════════════════════════════

  // ── Get tags aliased to this tag ──
  app.get<{ Params: { id: string } }>("/definitions/:id/aliases", async (req, reply) => {
    const existing = await storage.getDefinition(req.params.id);
    if (!existing) return reply.status(404).send({ error: "Tag definition not found" });
    const aliases = await storage.getAliasesOf(req.params.id);
    return reply.send(aliases);
  });

  // ── Resolve a tag through its alias chain ──
  app.get<{ Params: { id: string } }>("/definitions/:id/resolve", async (req, reply) => {
    const resolved = await storage.resolveAlias(req.params.id);
    if (!resolved) return reply.status(404).send({ error: "Tag definition not found" });
    return reply.send(resolved);
  });

  // ═══════════════════════════════════════════════
  // Tag Bridge: Migration & Sync
  // ═══════════════════════════════════════════════

  // ── Get migration status ──
  app.get("/migration-status", async (_req, reply) => {
    const status = await getMigrationStatus(app.db);
    return reply.send(status);
  });

  // ── Trigger migration ──
  app.post<{ Querystring: { force?: string } }>("/migrate", async (req, reply) => {
    const force = req.query.force === "true";
    if (force) {
      await resetMigrationFlag(app.db);
    }
    const result = await migrateExistingTags(app.db);
    return reply.send(result);
  });
}
