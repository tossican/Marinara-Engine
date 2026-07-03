// ──────────────────────────────────────────────
// Storage: Tag Definitions, Folders & Assignments
// ──────────────────────────────────────────────
import { eq, and } from "drizzle-orm";
import type { DB } from "../../db/connection.js";
import { tagDefinitions, tagFolders, tagAssignments } from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";

// ── Types ──
export type TagCategory = "character" | "lorebook" | "chat" | "background" | "preset" | "connection";

export interface TagDefinitionRow {
  id: string;
  category: string;
  name: string;
  description: string;
  folderId: string | null;
  aliasedTo: string | null;
  order: number;
  fgColor: string | null;
  bgColor: string | null;
  borderColor: string | null;
  isIgnored: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TagFolderRow {
  id: string;
  category: string;
  name: string;
  parentFolderId: string | null;
  order: number;
  fgColor: string | null;
  bgColor: string | null;
  borderColor: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TagAssignmentRow {
  id: string;
  tagId: string;
  itemType: string;
  itemId: string;
  createdAt: string;
}

export function createTagsStorage(db: DB) {
  return {
    // ═══════════════════════════════════════════════
    // Tag Definitions
    // ═══════════════════════════════════════════════

    async listDefinitions(category?: string): Promise<TagDefinitionRow[]> {
      if (category) {
        return db
          .select()
          .from(tagDefinitions)
          .where(eq(tagDefinitions.category, category))
          .orderBy(tagDefinitions.order, tagDefinitions.name);
      }
      return db.select().from(tagDefinitions).orderBy(tagDefinitions.category, tagDefinitions.order, tagDefinitions.name);
    },

    async getDefinition(id: string): Promise<TagDefinitionRow | null> {
      const rows = await db.select().from(tagDefinitions).where(eq(tagDefinitions.id, id));
      return (rows[0] as TagDefinitionRow) ?? null;
    },

    async getDefinitionByName(category: string, name: string): Promise<TagDefinitionRow | null> {
      const rows = await db
        .select()
        .from(tagDefinitions)
        .where(and(eq(tagDefinitions.category, category), eq(tagDefinitions.name, name)));
      return (rows[0] as TagDefinitionRow) ?? null;
    },

    async createDefinition(input: {
      category: string;
      name: string;
      description?: string;
      folderId?: string | null;
      fgColor?: string | null;
      bgColor?: string | null;
      borderColor?: string | null;
    }): Promise<TagDefinitionRow | null> {
      const id = newId();
      const timestamp = now();
      await db.insert(tagDefinitions).values({
        id,
        category: input.category,
        name: input.name,
        description: input.description ?? "",
        folderId: input.folderId ?? null,
        aliasedTo: null,
        order: 0,
        fgColor: input.fgColor ?? null,
        bgColor: input.bgColor ?? null,
        borderColor: input.borderColor ?? null,
        isIgnored: false,
        usageCount: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      return this.getDefinition(id);
    },

    async updateDefinition(
      id: string,
      data: Partial<{
        name: string;
        description: string;
        folderId: string | null;
        aliasedTo: string | null;
        order: number;
        fgColor: string | null;
        bgColor: string | null;
        borderColor: string | null;
        isIgnored: boolean;
        usageCount: number;
      }>,
    ): Promise<TagDefinitionRow | null> {
      await db
        .update(tagDefinitions)
        .set({
          ...(data.name !== undefined && { name: data.name }),
          ...(data.description !== undefined && { description: data.description }),
          ...(data.folderId !== undefined && { folderId: data.folderId }),
          ...(data.aliasedTo !== undefined && { aliasedTo: data.aliasedTo }),
          ...(data.order !== undefined && { order: data.order }),
          ...(data.fgColor !== undefined && { fgColor: data.fgColor }),
          ...(data.bgColor !== undefined && { bgColor: data.bgColor }),
          ...(data.borderColor !== undefined && { borderColor: data.borderColor }),
          ...(data.isIgnored !== undefined && { isIgnored: data.isIgnored }),
          ...(data.usageCount !== undefined && { usageCount: data.usageCount }),
          updatedAt: now(),
        })
        .where(eq(tagDefinitions.id, id));
      return this.getDefinition(id);
    },

    async deleteDefinition(id: string): Promise<void> {
      // Cascade on tag_assignments handles cleanup via FK
      await db.delete(tagDefinitions).where(eq(tagDefinitions.id, id));
    },

    async reorderDefinitions(orderedIds: string[]): Promise<void> {
      const timestamp = now();
      await db.transaction(async (tx) => {
        for (let i = 0; i < orderedIds.length; i++) {
          await tx
            .update(tagDefinitions)
            .set({ order: i, updatedAt: timestamp })
            .where(eq(tagDefinitions.id, orderedIds[i]!));
        }
      });
    },

    // ═══════════════════════════════════════════════
    // Tag Folders
    // ═══════════════════════════════════════════════

    async listFolders(category?: string): Promise<TagFolderRow[]> {
      if (category) {
        return db
          .select()
          .from(tagFolders)
          .where(eq(tagFolders.category, category))
          .orderBy(tagFolders.order, tagFolders.name);
      }
      return db.select().from(tagFolders).orderBy(tagFolders.category, tagFolders.order, tagFolders.name);
    },

    async getFolder(id: string): Promise<TagFolderRow | null> {
      const rows = await db.select().from(tagFolders).where(eq(tagFolders.id, id));
      return (rows[0] as TagFolderRow) ?? null;
    },

    async createFolder(input: {
      category: string;
      name: string;
      parentFolderId?: string | null;
      fgColor?: string | null;
      bgColor?: string | null;
      borderColor?: string | null;
    }): Promise<TagFolderRow | null> {
      const id = newId();
      const timestamp = now();
      await db.insert(tagFolders).values({
        id,
        category: input.category,
        name: input.name,
        parentFolderId: input.parentFolderId ?? null,
        order: 0,
        fgColor: input.fgColor ?? null,
        bgColor: input.bgColor ?? null,
        borderColor: input.borderColor ?? null,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      return this.getFolder(id);
    },

    async updateFolder(
      id: string,
      data: Partial<{
        name: string;
        parentFolderId: string | null;
        order: number;
        fgColor: string | null;
        bgColor: string | null;
        borderColor: string | null;
      }>,
    ): Promise<TagFolderRow | null> {
      await db
        .update(tagFolders)
        .set({
          ...(data.name !== undefined && { name: data.name }),
          ...(data.parentFolderId !== undefined && { parentFolderId: data.parentFolderId }),
          ...(data.order !== undefined && { order: data.order }),
          ...(data.fgColor !== undefined && { fgColor: data.fgColor }),
          ...(data.bgColor !== undefined && { bgColor: data.bgColor }),
          ...(data.borderColor !== undefined && { borderColor: data.borderColor }),
          updatedAt: now(),
        })
        .where(eq(tagFolders.id, id));
      return this.getFolder(id);
    },

    async deleteFolder(id: string): Promise<void> {
      // Move child tags to parent folder before deleting
      const folder = await this.getFolder(id);
      const parentFolderId = folder?.parentFolderId ?? null;

      await db.transaction(async (tx) => {
        // Re-parent tags in this folder
        await tx
          .update(tagDefinitions)
          .set({ folderId: parentFolderId, updatedAt: now() })
          .where(eq(tagDefinitions.folderId, id));

        // Re-parent child folders
        await tx
          .update(tagFolders)
          .set({ parentFolderId, updatedAt: now() })
          .where(eq(tagFolders.parentFolderId, id));

        // Delete the folder itself
        await tx.delete(tagFolders).where(eq(tagFolders.id, id));
      });
    },

    async reorderFolders(orderedIds: string[]): Promise<void> {
      const timestamp = now();
      await db.transaction(async (tx) => {
        for (let i = 0; i < orderedIds.length; i++) {
          await tx
            .update(tagFolders)
            .set({ order: i, updatedAt: timestamp })
            .where(eq(tagFolders.id, orderedIds[i]!));
        }
      });
    },

    // ═══════════════════════════════════════════════
    // Tag Assignments
    // ═══════════════════════════════════════════════

    async listAssignments(tagId?: string): Promise<TagAssignmentRow[]> {
      if (tagId) {
        return db.select().from(tagAssignments).where(eq(tagAssignments.tagId, tagId));
      }
      return db.select().from(tagAssignments);
    },

    async listAssignmentsForItem(itemType: string, itemId: string): Promise<TagAssignmentRow[]> {
      return db
        .select()
        .from(tagAssignments)
        .where(and(eq(tagAssignments.itemType, itemType), eq(tagAssignments.itemId, itemId)));
    },

    async assignTag(tagId: string, itemType: string, itemId: string): Promise<void> {
      const id = newId();
      const timestamp = now();
      try {
        await db.insert(tagAssignments).values({
          id,
          tagId,
          itemType,
          itemId,
          createdAt: timestamp,
        });
        // Update usage count (JS-computed for file-backed store compatibility)
        const currentDef = await this.getDefinition(tagId);
        await db
          .update(tagDefinitions)
          .set({ usageCount: ((currentDef?.usageCount ?? 0)) + 1, updatedAt: timestamp })
          .where(eq(tagDefinitions.id, tagId));
      } catch {
        // Unique constraint — assignment already exists, ignore
      }
    },

    async unassignTag(tagId: string, itemType: string, itemId: string): Promise<void> {
      const timestamp = now();
      await db
        .delete(tagAssignments)
        .where(and(eq(tagAssignments.tagId, tagId), eq(tagAssignments.itemType, itemType), eq(tagAssignments.itemId, itemId)));
      // Decrement usage count (JS-computed for file-backed store compatibility)
      const currentDef = await this.getDefinition(tagId);
      await db
        .update(tagDefinitions)
        .set({ usageCount: Math.max((currentDef?.usageCount ?? 1) - 1, 0), updatedAt: timestamp })
        .where(eq(tagDefinitions.id, tagId));
    },

    async reassignAll(oldTagId: string, newTagId: string): Promise<void> {
      const timestamp = now();
      await db.transaction(async (tx) => {
        // Get all assignments for the old tag
        const oldAssignments = await tx
          .select()
          .from(tagAssignments)
          .where(eq(tagAssignments.tagId, oldTagId));

        for (const assignment of oldAssignments) {
          // Check if the new tag already has an assignment for this item
          const existing = await tx
            .select()
            .from(tagAssignments)
            .where(
              and(
                eq(tagAssignments.tagId, newTagId),
                eq(tagAssignments.itemType, assignment.itemType),
                eq(tagAssignments.itemId, assignment.itemId),
              ),
            );

          if (existing.length === 0) {
            // Update the assignment to point to the new tag
            await tx
              .update(tagAssignments)
              .set({ tagId: newTagId })
              .where(eq(tagAssignments.id, assignment.id));
          } else {
            // Already assigned to new tag, just delete the old one
            await tx.delete(tagAssignments).where(eq(tagAssignments.id, assignment.id));
          }
        }

        // Recalculate usage counts for both tags (JS-computed for file-backed store compatibility)
        const newAssignments = await tx
          .select()
          .from(tagAssignments)
          .where(eq(tagAssignments.tagId, newTagId));
        const remainingOld = await tx
          .select()
          .from(tagAssignments)
          .where(eq(tagAssignments.tagId, oldTagId));

        await tx
          .update(tagDefinitions)
          .set({ usageCount: newAssignments.length, updatedAt: timestamp })
          .where(eq(tagDefinitions.id, newTagId));

        await tx
          .update(tagDefinitions)
          .set({ usageCount: remainingOld.length, updatedAt: timestamp })
          .where(eq(tagDefinitions.id, oldTagId));
      });
    },

    async removeAssignmentsFromTag(tagId: string): Promise<void> {
      const timestamp = now();
      await db.delete(tagAssignments).where(eq(tagAssignments.tagId, tagId));
      await db
        .update(tagDefinitions)
        .set({ usageCount: 0, updatedAt: timestamp })
        .where(eq(tagDefinitions.id, tagId));
    },

    // ═══════════════════════════════════════════════
    // Alias Resolution
    // ═══════════════════════════════════════════════

    /**
     * Resolve a tag through its alias chain to the canonical tag.
     */
    async resolveAlias(tagId: string): Promise<TagDefinitionRow | null> {
      let current = await this.getDefinition(tagId);
      if (!current) return null;

      const visited = new Set<string>();
      while (current.aliasedTo && !visited.has(current.id)) {
        visited.add(current.id);
        const canonical = await this.getDefinition(current.aliasedTo);
        if (!canonical) break;
        current = canonical;
      }
      return current;
    },

    /**
     * Get all tags that are aliased to the given tag.
     */
    async getAliasesOf(tagId: string): Promise<TagDefinitionRow[]> {
      return db.select().from(tagDefinitions).where(eq(tagDefinitions.aliasedTo, tagId)) as Promise<TagDefinitionRow[]>;
    },

    /**
     * Set or clear the alias on a tag.
     */
    async setAlias(tagId: string, aliasedTo: string | null): Promise<TagDefinitionRow | null> {
      return this.updateDefinition(tagId, { aliasedTo });
    },
  };
}
