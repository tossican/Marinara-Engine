// ──────────────────────────────────────────────
// Tag Manager Types
// ──────────────────────────────────────────────
// First-class tag management system. Tags are category-scoped entities
// with their own DB rows (colors, descriptions, aliases, folders, usage
// counts). A temporary bridge layer keeps legacy JSON-array tags in sync
// until all systems are updated to use the Tag Manager API directly.

/** Categories that have their own distinct set of tags. */
export type TagCategory = "character" | "lorebook" | "chat" | "background" | "preset" | "connection";

/** All valid tag categories as a readonly array. */
export const TAG_CATEGORIES: readonly TagCategory[] = ["character", "lorebook", "chat", "background", "preset", "connection"];

/** Item types that can have tags assigned. */
export type TagItemType = TagCategory;

/** Sort keys for the tag editor. */
export type TagSortKey = "name-asc" | "name-desc" | "oldest" | "newest" | "used-most" | "used-least";

/** Special virtual folder ID for the permanent "Ignored on Import" folder. */
export const IGNORED_ON_IMPORT_FOLDER_ID = "__ignored_on_import__";

// ── Tag Definition ──

/** A first-class tag entity stored in the `tag_definitions` table. */
export interface TagDefinition {
  id: string;
  category: TagCategory;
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

/** Input for creating a new tag definition. */
export interface CreateTagDefinitionInput {
  category: TagCategory;
  name: string;
  description?: string;
  folderId?: string | null;
  fgColor?: string | null;
  bgColor?: string | null;
  borderColor?: string | null;
}

/** Input for updating a tag definition (all fields optional). */
export interface UpdateTagDefinitionInput {
  name?: string;
  description?: string;
  folderId?: string | null;
  aliasedTo?: string | null;
  order?: number;
  fgColor?: string | null;
  bgColor?: string | null;
  borderColor?: string | null;
  isIgnored?: boolean;
}

// ── Tag Folder ──

/** A collapsible folder that groups tags within a category. */
export interface TagFolder {
  id: string;
  category: TagCategory;
  name: string;
  parentFolderId: string | null;
  order: number;
  fgColor: string | null;
  bgColor: string | null;
  borderColor: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Input for creating a new tag folder. */
export interface CreateTagFolderInput {
  category: TagCategory;
  name: string;
  parentFolderId?: string | null;
  fgColor?: string | null;
  bgColor?: string | null;
  borderColor?: string | null;
}

/** Input for updating a tag folder (all fields optional). */
export interface UpdateTagFolderInput {
  name?: string;
  parentFolderId?: string | null;
  order?: number;
  fgColor?: string | null;
  bgColor?: string | null;
  borderColor?: string | null;
}

// ── Tag Assignment ──

/** A junction-table row linking a tag to an item. */
export interface TagAssignment {
  id: string;
  tagId: string;
  itemType: TagItemType;
  itemId: string;
  createdAt: string;
}

// ── Merge / Alias Operations ──

/** Input for the merge/alias operation. */
export interface MergeTagInput {
  oldTagId: string;
  newTagId: string;
  makeAlias: boolean;
}

/** Result of a merge/alias operation. */
export interface MergeTagResult {
  ok: boolean;
  affectedCount: number;
  makeAlias: boolean;
}

/** Result of a delete-with-ignore operation. */
export interface DeleteTagResult {
  ok: boolean;
  affectedCount: number;
  ignored: boolean;
}

// ── Composite Types for UI ──

/** A tag definition with its aliases and assignments expanded. */
export interface TagDefinitionWithRelations extends TagDefinition {
  /** Tags that are aliased to this tag. */
  aliases: TagDefinition[];
  /** Items that use this tag. */
  assignments: TagAssignment[];
}

/** Metadata for a tag category tab. */
export interface TagCategoryMeta {
  id: TagCategory;
  label: string;
  icon: string;
}

/** All tag category tabs for the editor's tab rail. */
export const TAG_CATEGORY_TABS: readonly TagCategoryMeta[] = [
  { id: "character", label: "Character", icon: "users" },
  { id: "lorebook", label: "Lorebook", icon: "book" },
  { id: "chat", label: "Chat", icon: "message-square" },
  { id: "background", label: "Background", icon: "image" },
  { id: "preset", label: "Preset", icon: "sliders" },
  { id: "connection", label: "Connection", icon: "plug" },
];
