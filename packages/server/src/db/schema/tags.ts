// ──────────────────────────────────────────────
// Schema: Tag Definitions, Folders & Assignments
// ──────────────────────────────────────────────
// First-class tag management system. Tags are category-scoped entities
// with their own DB rows (colors, descriptions, aliases, folders, usage
// counts). A temporary bridge layer keeps legacy JSON-array tags in sync
// until all systems are updated to use the Tag Manager API directly.
//
// Categories: character | lorebook | chat | background | preset | connection
// Each category has its own distinct set of tags — a tag named "fantasy"
// in Characters is different from "fantasy" in Lorebooks.
//
// The "Ignored on Import" folder is a special permanent folder (not stored
// as a row in tag_folders; it's a virtual folder identified by is_ignored
// on tag_definitions). Tags in this folder are stripped from items on import.
import { sqliteTable, text, integer, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Tag definitions — the first-class tag entity.
 * Each tag belongs to exactly one category and optionally one folder.
 * Tags can be aliased to another tag (in the same category) via `aliasedTo`.
 * When a tag is aliased, it still exists as a row but all lookups resolve
 * through the canonical tag. The `usageCount` is a cached count of
 * tag_assignments rows pointing at this tag, updated on assign/unassign.
 */
export const tagDefinitions = sqliteTable("tag_definitions", {
  id: text("id").primaryKey(),
  /** Which category this tag belongs to: character | lorebook | chat | background | preset | connection */
  category: text("category").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** Folder this tag belongs to, or NULL for root-level */
  folderId: text("folder_id"),
  /** ID of the canonical tag this tag is aliased to, or NULL if not an alias */
  aliasedTo: text("aliased_to"),
  /** Display order among siblings (lower = higher in the list) */
  order: integer("order").notNull().default(0),
  /** Override foreground color (CSS value) or NULL for default */
  fgColor: text("fg_color"),
  /** Override background color (CSS value) or NULL for default */
  bgColor: text("bg_color"),
  /** Override border color (CSS value) or NULL for default */
  borderColor: text("border_color"),
  /** SQLite-style "true"/"false" — when true, tag is in the "Ignored on Import" virtual folder */
  isIgnored: text("is_ignored").notNull().default("false"),
  /** Cached count of items using this tag (updated on assign/unassign) */
  usageCount: integer("usage_count").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => ({
  /** No duplicate tag names within a category */
  tagCategoryNameUnique: uniqueIndex("uniq_tag_definitions_category_name").on(table.category, table.name),
}));

/**
 * Tag folders — collapsible containers that group tags within a category.
 * Folders can be nested via `parentFolderId`. The special "Ignored on Import"
 * folder is NOT stored here — it's a virtual folder identified by the
 * `is_ignored` flag on tag_definitions.
 */
export const tagFolders = sqliteTable("tag_folders", {
  id: text("id").primaryKey(),
  /** Which category this folder belongs to */
  category: text("category").notNull(),
  name: text("name").notNull(),
  /** Parent folder for nesting, or NULL for root-level */
  parentFolderId: text("parent_folder_id"),
  /** Display order among siblings (lower = higher in the list) */
  order: integer("order").notNull().default(0),
  /** Override foreground color (CSS value) or NULL for default */
  fgColor: text("fg_color"),
  /** Override background color (CSS value) or NULL for default */
  bgColor: text("bg_color"),
  /** Override border color (CSS value) or NULL for default */
  borderColor: text("border_color"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/**
 * Tag assignments — junction table tracking which items use which tags.
 * This powers the "# of items" count circles and "Used by" lists in the
 * Tag Manager UI. The bridge layer keeps this in sync with legacy JSON
 * tag arrays (data.tags on characters, tags on lorebooks/personas) until
 * all systems are updated to use the Tag Manager API directly.
 */
export const tagAssignments = sqliteTable("tag_assignments", {
  id: text("id").primaryKey(),
  /** The tag definition this assignment references */
  tagId: text("tag_id")
    .notNull()
    .references(() => tagDefinitions.id, { onDelete: "cascade" }),
  /** Which type of item: character | lorebook | chat | background | preset | connection */
  itemType: text("item_type").notNull(),
  /** ID of the item */
  itemId: text("item_id").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => ({
  /** One assignment per tag-item pair */
  tagAssignmentUnique: uniqueIndex("uniq_tag_assignments_tag_item").on(table.tagId, table.itemType, table.itemId),
}));
