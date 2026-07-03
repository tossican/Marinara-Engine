// ──────────────────────────────────────────────
// Tag Editor — Full-page detail view
// Replaces the chat area when the Tag icon is clicked.
// Tabs: Character, Lorebook, Chat, Background, Preset, Connection
//
// Each category has its own distinct set of tags managed via
// tag_definitions / tag_folders / tag_assignments tables.
// ──────────────────────────────────────────────
import { useState, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { Modal } from "../ui/Modal";
import {
  DndContext,
  type DragEndEvent,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import {
  ArrowLeft,
  Tag as TagIcon,
  Plus,
  Trash2,
  Search,
  ChevronDown,
  FolderPlus,
  ArrowUpDown,
  CheckSquare2,
  Users,
  BookOpen,
  MessageSquare,
  Image,
  Sliders,
  Plug,
  Loader2,
  Copy,
  MoveRight,
  X,
  Palette,
  GitBranch,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { EditorTabRail, type EditorTabItem } from "../ui/EditorTabRail";
import { showConfirmDialog, showConfirmWithCheckbox } from "../../lib/app-dialogs";
import {
  useTagDefinitions,
  useTagFolders,
  useCreateTagDefinition,
  useUpdateTagDefinition,
  useDeleteTagDefinition,
  useMergeTag,
  useCreateTagFolder,
  useUpdateTagFolder,
  useDeleteTagFolder,
  useTagDefinitionWithRelations,
  useReorderTagDefinitions,
  useReorderTagFolders,
  tagKeys,
} from "../../hooks/use-tags";
import {
  buildTagFolderForest,
  canReparentTagFolder,
} from "@marinara-engine/shared";
import {
  type TagCategory,
  type TagDefinition,
  type TagFolder,
  type TagSortKey,
  type TagDefinitionWithRelations,
  IGNORED_ON_IMPORT_FOLDER_ID,
} from "@marinara-engine/shared";
import { TagEntryRow } from "./TagEntryRow";
import { TagFolderRow } from "./TagFolderRow";
import { TagMergeDialog } from "./TagMergeDialog";
import {
  TagBulkOpsDialog,
  type BulkOpType,
} from "./TagBulkOpsDialog";

// ── Constants ──

const TABS: readonly EditorTabItem<TagCategory>[] = [
  { id: "character", label: "Character", icon: Users },
  { id: "lorebook", label: "Lorebook", icon: BookOpen },
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "background", label: "Background", icon: Image },
  { id: "preset", label: "Preset", icon: Sliders },
  { id: "connection", label: "Connection", icon: Plug },
];

const SORT_OPTIONS: Array<{ value: TagSortKey; label: string }> = [
  { value: "name-asc", label: "Name A→Z" },
  { value: "name-desc", label: "Name Z→A" },
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "used-most", label: "Used most" },
  { value: "used-least", label: "Used least" },
];

// ── FolderForest type alias (from shared util) ──


// ──────────────────────────────────────────────
// Main Component
// ──────────────────────────────────────────────

export function TagEditor() {
  const closeTagEditor = useUIStore((s) => s.closeTagEditor);
  const [activeCategory, setActiveCategory] = useState<TagCategory>("character");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<TagSortKey>("name-asc");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expandedTagId, setExpandedTagId] = useState<string | null>(null);
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());
  const [mergeSourceTag, setMergeSourceTag] = useState<TagDefinition | null>(null);
  const [bulkOpType, setBulkOpType] = useState<BulkOpType | null>(null);
  const [renameConflict, setRenameConflict] = useState<{ tag: TagDefinition; existingTag: TagDefinition; newName: string } | null>(null);

  // ── Data ──
  const { data: allDefinitions = [] } = useTagDefinitions();
  const { data: allFolders = [] } = useTagFolders();

  const definitions = useMemo(
    () => allDefinitions.filter((t) => t.category === activeCategory),
    [allDefinitions, activeCategory],
  );
  const folders = useMemo(
    () => allFolders.filter((f) => f.category === activeCategory),
    [allFolders, activeCategory],
  );

  const createDefinition = useCreateTagDefinition();
  const updateDefinition = useUpdateTagDefinition();
  const deleteDefinition = useDeleteTagDefinition();
  const mergeTag = useMergeTag();
  const createFolder = useCreateTagFolder();
  const updateFolder = useUpdateTagFolder();
  const deleteFolder = useDeleteTagFolder();
  const reorderDefinitions = useReorderTagDefinitions();
  const reorderFolders = useReorderTagFolders();

  // ── DnD sensors ──
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
  );

  // ── Folder tree ──
  const folderForest = useMemo(() => {
    // Filter out the ignored-on-import virtual folder — it's rendered separately.
    const realFolders = folders.filter(() => true);
    return buildTagFolderForest(realFolders);
  }, [folders]);

  const tagsByFolder = useMemo(() => {
    const map = new Map<string | null, TagDefinition[]>();
    map.set(null, []);
    for (const f of folders) map.set(f.id, []);
    for (const t of definitions) {
      const key = t.folderId ?? null;
      const list = map.get(key);
      if (list) list.push(t);
      else map.get(null)!.push(t);
    }
    return map;
  }, [definitions, folders]);

  // ── Sorting & Filtering ──
  const showFolderGrouping = !search.trim() && sortKey === "name-asc";

  const sortedDefinitions = useMemo(() => {
    const filtered = search.trim()
      ? definitions.filter((t) =>
          t.name.toLowerCase().includes(search.toLowerCase()) ||
          t.description.toLowerCase().includes(search.toLowerCase()),
        )
      : definitions;

    const sorted = [...filtered];
    switch (sortKey) {
      case "name-asc":
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "name-desc":
        sorted.sort((a, b) => b.name.localeCompare(a.name));
        break;
      case "oldest":
        sorted.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        break;
      case "newest":
        sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        break;
      case "used-most":
        sorted.sort((a, b) => b.usageCount - a.usageCount);
        break;
      case "used-least":
        sorted.sort((a, b) => a.usageCount - b.usageCount);
        break;
    }
    return sorted;
  }, [definitions, search, sortKey]);

  // ── Ignored tags (virtual folder) ──
  const ignoredTags = useMemo(
    () => definitions.filter((t) => t.isIgnored),
    [definitions],
  );

  // ── Handlers ──

  const handleClose = useCallback(() => {
    closeTagEditor();
  }, [closeTagEditor]);

  const handleAddTag = useCallback(async () => {
    const name = window.prompt("New tag name:");
    if (!name?.trim()) return;
    try {
      await createDefinition.mutateAsync({
        category: activeCategory,
        name: name.trim(),
      });
      toast.success(`Tag "${name.trim()}" created`);
    } catch (e) {
      toast.error("Failed to create tag");
      console.error(e);
    }
  }, [activeCategory, createDefinition]);

  const handleAddFolder = useCallback(async () => {
    const name = window.prompt("New folder name:");
    if (!name?.trim()) return;
    try {
      await createFolder.mutateAsync({
        category: activeCategory,
        name: name.trim(),
      });
      toast.success(`Folder "${name.trim()}" created`);
    } catch (e) {
      toast.error("Failed to create folder");
      console.error(e);
    }
  }, [activeCategory, createFolder]);

  const handleRenameTag = useCallback(
    async (id: string, newName: string) => {
      if (!newName.trim()) return false;
      const trimmed = newName.trim();
      // Check for name conflict in the same category
      const conflict = definitions.find(
        (t) => t.id !== id && t.name.toLowerCase() === trimmed.toLowerCase(),
      );
      if (conflict) {
        const sourceTag = definitions.find((t) => t.id === id);
        if (sourceTag) {
          setRenameConflict({ tag: sourceTag, existingTag: conflict, newName: trimmed });
        }
        return false;
      }
      try {
        await updateDefinition.mutateAsync({ id, name: trimmed });
        return true;
      } catch (e) {
        toast.error("Failed to rename tag");
        console.error(e);
        return false;
      }
    },
    [updateDefinition, definitions],
  );

  const handleDescriptionChange = useCallback(
    async (id: string, newDescription: string) => {
      try {
        await updateDefinition.mutateAsync({ id, description: newDescription });
      } catch (e) {
        toast.error("Failed to update tag description");
        console.error(e);
      }
    },
    [updateDefinition],
  );

  const handleRenameFolder = useCallback(
    async (id: string, newName: string) => {
      if (!newName.trim()) return false;
      try {
        await updateFolder.mutateAsync({ id, name: newName.trim() });
      } catch (e) {
        toast.error("Failed to rename folder");
        console.error(e);
      }
    },
    [updateFolder],
  );

  const handleDeleteTag = useCallback(
    async (tag: TagDefinition) => {
      const inIgnoreFolder = tag.isIgnored;
      const result = await showConfirmWithCheckbox({
        title: `Delete tag "${tag.name}"?`,
        message: "This will remove the tag from all items.",
        checkboxLabel: "Add to Ignore on Import list",
        confirmLabel: "Delete",
        cancelLabel: "Cancel",
      });
      if (!result.confirmed) return;
      try {
        await deleteDefinition.mutateAsync({
          id: tag.id,
          addToIgnoreList: result.checked,
        });
        toast.success(
          result.checked
            ? `Tag "${tag.name}" added to Ignore on Import`
            : `Tag "${tag.name}" deleted`,
        );
      } catch (e) {
        toast.error("Failed to delete tag");
        console.error(e);
      }
    },
    [deleteDefinition],
  );

  const handleDeleteFolder = useCallback(
    async (folder: TagFolder) => {
      const childCount = tagsByFolder.get(folder.id)?.length ?? 0;
      const confirmed = await showConfirmDialog({
        title: `Delete folder "${folder.name}"?`,
        message: `This will delete the folder. ${childCount > 0 ? `${childCount} tag${childCount === 1 ? "" : "s"} inside will be moved to the parent folder.` : "The folder is empty."}`,
        confirmLabel: "Delete",
        cancelLabel: "Cancel",
      });
      if (!confirmed) return;
      try {
        await deleteFolder.mutateAsync({ id: folder.id });
        toast.success(`Folder "${folder.name}" deleted`);
      } catch (e) {
        toast.error("Failed to delete folder");
        console.error(e);
      }
    },
    [deleteFolder, tagsByFolder],
  );

  const handleMoveTagToFolder = useCallback(
    async (tagId: string, folderId: string | null) => {
      try {
        // "__IGNORED__" sentinel moves tag to the virtual Ignored on Import folder
        if (folderId === "__IGNORED__") {
          await updateDefinition.mutateAsync({ id: tagId, isIgnored: true, folderId: null });
        } else {
          // Moving to a real folder or root — clear ignored flag
          await updateDefinition.mutateAsync({ id: tagId, folderId, isIgnored: false });
        }
      } catch (e) {
        toast.error("Failed to move tag");
        console.error(e);
      }
    },
    [updateDefinition],
  );

  const handleMoveFolder = useCallback(
    async (folderId: string, parentFolderId: string | null) => {
      if (folderId === parentFolderId) return;
      if (
        parentFolderId &&
        !canReparentTagFolder(folders, folderId, parentFolderId).ok
      ) {
        toast.error("Cannot move folder into itself or its descendants");
        return;
      }
      try {
        await updateFolder.mutateAsync({ id: folderId, parentFolderId });
      } catch (e) {
        toast.error("Failed to move folder");
        console.error(e);
      }
    },
    [updateFolder, folders],
  );

  const handleUpdateTagColor = useCallback(
    async (
      id: string,
      colors: { fgColor?: string | null; bgColor?: string | null; borderColor?: string | null },
    ) => {
      try {
        await updateDefinition.mutateAsync({ id, ...colors });
      } catch (e) {
        toast.error("Failed to update tag color");
        console.error(e);
      }
    },
    [updateDefinition],
  );

  const handleUpdateFolderColor = useCallback(
    async (
      id: string,
      colors: { fgColor?: string | null; bgColor?: string | null; borderColor?: string | null },
    ) => {
      try {
        await updateFolder.mutateAsync({ id, ...colors });
      } catch (e) {
        toast.error("Failed to update folder color");
        console.error(e);
      }
    },
    [updateFolder],
  );

  const handleToggleExpand = useCallback((id: string) => {
    setExpandedTagId((prev) => (prev === id ? null : id));
  }, []);

  const handleMergeTag = useCallback(
    async (sourceTagId: string, targetTagId: string, makeAlias: boolean) => {
      try {
        const result = await mergeTag.mutateAsync({
          oldTagId: sourceTagId,
          newTagId: targetTagId,
          makeAlias,
        });
        if (result.ok) {
          toast.success(
            makeAlias
              ? `Alias created (${result.affectedCount} assignments updated)`
              : `Tags merged (${result.affectedCount} assignments moved)`,
          );
          setMergeSourceTag(null);
        }
      } catch (e) {
        toast.error("Failed to merge tags");
        console.error(e);
      }
    },
    [mergeTag],
  );

  const mergeCandidates = useMemo(
    () => definitions.filter((t) => t.id !== mergeSourceTag?.id),
    [definitions, mergeSourceTag],
  );

  // ── Bulk operations handlers ──
  const bulkSelectedTags = useMemo(
    () => definitions.filter((d) => selectedIds.has(d.id)),
    [definitions, selectedIds],
  );

  const handleBulkColor = useCallback(
    async (result: {
      fgColor?: string | null;
      bgColor?: string | null;
      borderColor?: string | null;
    }) => {
      let count = 0;
      for (const tag of bulkSelectedTags) {
        try {
          await updateDefinition.mutateAsync({
            id: tag.id,
            ...result,
          });
          count++;
        } catch (e) {
          console.error(`Failed to update color for tag ${tag.id}`, e);
        }
      }
      toast.success(`Updated colors for ${count} tag${count !== 1 ? "s" : ""}`);
      exitSelectionMode();
    },
    [bulkSelectedTags, updateDefinition],
  );

  const handleBulkMove = useCallback(
    async (targetFolderId: string | null, isIgnored: boolean) => {
      let count = 0;
      for (const tag of bulkSelectedTags) {
        try {
          await updateDefinition.mutateAsync({
            id: tag.id,
            folderId: targetFolderId,
            isIgnored,
          });
          count++;
        } catch (e) {
          console.error(`Failed to move tag ${tag.id}`, e);
        }
      }
      toast.success(
        `Moved ${count} tag${count !== 1 ? "s" : ""} to ${isIgnored ? "Ignored on Import" : "target folder"}`,
      );
      exitSelectionMode();
    },
    [bulkSelectedTags, updateDefinition],
  );

  const handleBulkMerge = useCallback(
    async (targetTagId: string, makeAlias: boolean) => {
      let count = 0;
      for (const tag of bulkSelectedTags) {
        try {
          const result = await mergeTag.mutateAsync({
            oldTagId: tag.id,
            newTagId: targetTagId,
            makeAlias,
          });
          if (result.ok) count++;
        } catch (e) {
          console.error(`Failed to merge tag ${tag.id}`, e);
        }
      }
      toast.success(
        `${count} tag${count !== 1 ? "s" : ""} ${makeAlias ? "aliased" : "merged"} into target`,
      );
      exitSelectionMode();
    },
    [bulkSelectedTags, mergeTag],
  );

  const handleToggleFolderCollapse = useCallback((id: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // ── Selection mode ──
  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const visibleTagIds = sortedDefinitions.map((t) => t.id);

  // ── Render helpers ──

  const renderFolderTree = (folder: TagFolder, depth = 0): React.ReactNode => {
    const isCollapsed = collapsedFolders.has(folder.id);
    const folderTags = tagsByFolder.get(folder.id) ?? [];
    const childFolders = folderForest.childrenByParent.get(folder.id) ?? [];
    return (
      <div key={folder.id} style={{ marginLeft: depth > 0 ? 16 : 0 }}>
        <TagFolderRow
          folder={folder}
          tagCount={folderTags.length}
          dragId={folder.id}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => handleToggleFolderCollapse(folder.id)}
          allFolders={folders}
          onRename={(newName) => handleRenameFolder(folder.id, newName)}
          onMove={(parentId) => handleMoveFolder(folder.id, parentId)}
          onDelete={() => handleDeleteFolder(folder)}
          onColorChange={(colors) => handleUpdateFolderColor(folder.id, colors)}
        />
        {!isCollapsed && (
          <div className="ml-4 space-y-1.5">
            {childFolders.map((child) => renderFolderTree(child, depth + 1))}
            {folderTags.map((tag) => (
              <TagEntryRow
                key={tag.id}
                tag={tag}
                folders={folders}
                isExpanded={expandedTagId === tag.id}
                onToggleExpand={() => handleToggleExpand(tag.id)}
                onRename={(newName) => handleRenameTag(tag.id, newName)}
                onDelete={() => handleDeleteTag(tag)}
                onMoveToFolder={(folderId) => handleMoveTagToFolder(tag.id, folderId)}
                onColorChange={(colors) => handleUpdateTagColor(tag.id, colors)}
                selectionMode={selectionMode}
                isSelected={selectedIds.has(tag.id)}
                onToggleSelected={() => toggleSelection(tag.id)}
                onMerge={() => setMergeSourceTag(tag)}
                onDescriptionChange={(desc) => handleDescriptionChange(tag.id, desc)}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  const rootTags = tagsByFolder.get(null) ?? [];

  const handleTagDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const ids = rootTags.map((t) => t.id);
      const oldIndex = ids.indexOf(active.id as string);
      const newIndex = ids.indexOf(over.id as string);
      if (oldIndex === -1 || newIndex === -1) return;
      const newOrder = arrayMove(ids, oldIndex, newIndex);
      reorderDefinitions.mutate(newOrder);
    },
    [rootTags, reorderDefinitions],
  );

  const handleFolderDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const ids = folderForest.roots.map((f) => f.id);
      const oldIndex = ids.indexOf(active.id as string);
      const newIndex = ids.indexOf(over.id as string);
      if (oldIndex === -1 || newIndex === -1) return;
      const newOrder = arrayMove(ids, oldIndex, newIndex);
      reorderFolders.mutate(newOrder);
    },
    [folderForest, reorderFolders],
  );

  // ── Render ──

  return (
    <div className="mari-editor-root flex h-full flex-col">
      {/* Header */}
      <div className="mari-editor-header">
        <button onClick={handleClose} className="mari-editor-action inline-flex">
          <ArrowLeft size="1rem" />
        </button>
        <div className="mari-editor-icon-tile">
          <TagIcon size="1.125rem" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="mari-editor-title truncate text-base">Tag Manager</h2>
          <p className="mari-editor-meta">
            {definitions.length} tags • {folders.length} folders • {activeCategory}
          </p>
        </div>
      </div>

      {/* Body: Side-tabs + Content */}
      <div className="mari-editor-body @max-5xl:flex-col">
        <EditorTabRail
          tabs={TABS}
          activeId={activeCategory}
          onChange={(cat) => {
            setActiveCategory(cat);
            setSearch("");
            setSelectionMode(false);
            setSelectedIds(new Set());
            setExpandedTagId(null);
          }}
          getBadge={(catId) => {
            const count = allDefinitions.filter((t) => t.category === catId).length;
            return count > 0 ? count : null;
          }}
        />

        {/* Tab Content */}
        <div className="mari-editor-content @max-5xl:p-4">
          <div className="mari-editor-content-inner mari-editor-content-inner--wide">
            {/* Toolbar: Search + Sort + Select + Add Folder + Add Tag */}
            <div className="mari-editor-toolbar flex flex-wrap items-stretch gap-2 p-2">
              <div className="relative min-w-0 flex-[1_1_12rem]">
                <Search
                  size="0.8125rem"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
                />
                <input
                  type="text"
                  placeholder="Search tags…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="mari-editor-field w-full py-2.5 pl-8 pr-3 text-xs"
                />
              </div>
              <div className="relative shrink-0">
                <ArrowUpDown
                  size="0.8125rem"
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
                />
                <select
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as TagSortKey)}
                  className="mari-editor-field h-full appearance-none py-2.5 pl-8 pr-6 text-xs"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => {
                  if (selectionMode) exitSelectionMode();
                  else setSelectionMode(true);
                }}
                className={cn(
                  "mari-editor-action flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-xs",
                  selectionMode &&
                    "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-button-text-active)]",
                )}
                title="Select tags for bulk operations"
              >
                <CheckSquare2 size="0.8125rem" />
                Select
              </button>
              <button
                onClick={handleAddFolder}
                className="mari-editor-action flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-xs"
                title="Create a new folder"
              >
                <FolderPlus size="0.8125rem" />
                Add Folder
              </button>
              <button
                onClick={handleAddTag}
                className="mari-editor-action mari-editor-action--primary inline-flex shrink-0"
              >
                <Plus size="0.8125rem" />
                Add Tag
              </button>
            </div>

            {/* Selection mode bar */}
            {selectionMode && (
              <div className="mari-editor-toolbar flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                  {selectedIds.size} selected
                </span>
                <button
                  onClick={() => setSelectedIds(new Set(visibleTagIds))}
                  disabled={visibleTagIds.length === 0}
                  className="mari-editor-action mari-editor-action--compact px-2.5 py-1 text-[0.625rem] disabled:opacity-40"
                >
                  Select all
                </button>
                <button
                  onClick={() => setSelectedIds(new Set())}
                  disabled={selectedIds.size === 0}
                  className="rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-40"
                >
                  Clear
                </button>
                <button
                  onClick={() => setBulkOpType("color")}
                  disabled={selectedIds.size === 0}
                  className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.625rem] disabled:opacity-40"
                >
                  <Palette size="0.6875rem" />
                  Color
                </button>
                <button
                  onClick={() => setBulkOpType("move")}
                  disabled={selectedIds.size === 0}
                  className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.625rem] disabled:opacity-40"
                >
                  <MoveRight size="0.6875rem" />
                  Move
                </button>
                <button
                  onClick={() => setBulkOpType("merge")}
                  disabled={selectedIds.size === 0}
                  className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.625rem] disabled:opacity-40"
                >
                  <GitBranch size="0.6875rem" />
                  Merge
                </button>
                <button
                  onClick={async () => {
                    for (const id of selectedIds) {
                      const tag = definitions.find((t) => t.id === id);
                      if (tag) await handleDeleteTag(tag);
                    }
                    exitSelectionMode();
                  }}
                  disabled={selectedIds.size === 0}
                  className="mari-editor-action mari-editor-action--danger mari-editor-action--compact inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.625rem] disabled:opacity-40"
                >
                  <Trash2 size="0.6875rem" />
                  Delete
                </button>
                <button
                  onClick={exitSelectionMode}
                  className="rounded-lg px-2.5 py-1.5 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                >
                  Done
                </button>
              </div>
            )}

            {/* Summary line */}
            {definitions.length > 0 && (
              <div className="flex items-center gap-3 text-[0.6875rem] text-[var(--muted-foreground)]">
                <span>
                  {definitions.length} {definitions.length === 1 ? "tag" : "tags"}
                </span>
                {folders.length > 0 && (
                  <>
                    <span>•</span>
                    <span>
                      {folders.length} {folders.length === 1 ? "folder" : "folders"}
                    </span>
                  </>
                )}
                {ignoredTags.length > 0 && (
                  <>
                    <span>•</span>
                    <span>{ignoredTags.length} ignored on import</span>
                  </>
                )}
              </div>
            )}

            {/* Empty state */}
            {definitions.length === 0 && folders.length === 0 && (
              <div className="mari-editor-empty flex flex-col items-center gap-2 py-8 text-center">
                <TagIcon size="1.5rem" className="text-[var(--muted-foreground)]" />
                <p className="text-xs text-[var(--muted-foreground)]">
                  No tags yet — add one to get started
                </p>
              </div>
            )}

            {/* Folder-grouped view */}
            {showFolderGrouping && (definitions.length > 0 || folders.length > 0) && (
              <div className="space-y-3">
                {/* Folder tree */}
                {folders.length > 0 && (
                  <DndContext sensors={sensors} collisionDetection={undefined} onDragEnd={handleFolderDragEnd}>
                    <SortableContext items={folderForest.roots.map((f) => f.id)} strategy={verticalListSortingStrategy}>
                      <div className="space-y-1.5">
                        {folderForest.roots.map((folder) => renderFolderTree(folder))}
                      </div>
                    </SortableContext>
                  </DndContext>
                )}

                {/* Root tags */}
                <DndContext sensors={sensors} collisionDetection={undefined} onDragEnd={handleTagDragEnd}>
                  <SortableContext items={rootTags.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-1.5">
                      {rootTags.length === 0 && folders.length > 0 && (
                        <p className="py-3 text-center text-[0.625rem] italic text-[var(--muted-foreground)] opacity-50">
                          No tags at the root level
                        </p>
                      )}
                      {rootTags.map((tag) => (
                        <TagEntryRow
                          key={tag.id}
                          tag={tag}
                          folders={folders}
                          dragId={tag.id}
                          isExpanded={expandedTagId === tag.id}
                          onToggleExpand={() => handleToggleExpand(tag.id)}
                          onRename={(newName) => handleRenameTag(tag.id, newName)}
                          onDelete={() => handleDeleteTag(tag)}
                          onMoveToFolder={(folderId) => handleMoveTagToFolder(tag.id, folderId)}
                          onColorChange={(colors) => handleUpdateTagColor(tag.id, colors)}
                          selectionMode={selectionMode}
                          isSelected={selectedIds.has(tag.id)}
                          onToggleSelected={() => toggleSelection(tag.id)}
                          onMerge={() => setMergeSourceTag(tag)}
                          onDescriptionChange={(desc) => handleDescriptionChange(tag.id, desc)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>

                {/* Ignored on Import virtual folder */}
                {ignoredTags.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="mari-editor-panel flex items-center gap-2 px-3 py-2 opacity-70">
                      <ChevronDown size="0.8125rem" className="shrink-0" />
                      <span className="text-xs font-medium italic">Ignored on Import</span>
                      <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--muted-foreground)]/20 px-1 text-[0.625rem] font-medium">
                        {ignoredTags.length}
                      </span>
                    </div>
                    <div className="ml-4 space-y-1.5">
                      {ignoredTags.map((tag) => (
                        <TagEntryRow
                          key={tag.id}
                          tag={tag}
                          folders={folders}
                          isExpanded={expandedTagId === tag.id}
                          onToggleExpand={() => handleToggleExpand(tag.id)}
                          onRename={(newName) => handleRenameTag(tag.id, newName)}
                          onDelete={() => handleDeleteTag(tag)}
                          onMoveToFolder={(folderId) => handleMoveTagToFolder(tag.id, folderId)}
                          onColorChange={(colors) => handleUpdateTagColor(tag.id, colors)}
                          selectionMode={selectionMode}
                          isSelected={selectedIds.has(tag.id)}
                          onToggleSelected={() => toggleSelection(tag.id)}
                          onMerge={() => setMergeSourceTag(tag)}
                          onDescriptionChange={(desc) => handleDescriptionChange(tag.id, desc)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Flat view (search or non-default sort) */}
            {!showFolderGrouping && sortedDefinitions.length > 0 && (
              <div className="space-y-1.5">
                {sortedDefinitions.map((tag) => (
                  <TagEntryRow
                    key={tag.id}
                    tag={tag}
                    folders={folders}
                    isExpanded={expandedTagId === tag.id}
                    onToggleExpand={() => handleToggleExpand(tag.id)}
                    onRename={(newName) => handleRenameTag(tag.id, newName)}
                    onDelete={() => handleDeleteTag(tag)}
                    onMoveToFolder={(folderId) => handleMoveTagToFolder(tag.id, folderId)}
                    onColorChange={(colors) => handleUpdateTagColor(tag.id, colors)}
                    selectionMode={selectionMode}
                    isSelected={selectedIds.has(tag.id)}
                    onToggleSelected={() => toggleSelection(tag.id)}
                    onMerge={() => setMergeSourceTag(tag)}
                    onDescriptionChange={(desc) => handleDescriptionChange(tag.id, desc)}
                  />
                ))}
              </div>
            )}

            {/* Search with no matches */}
            {!showFolderGrouping &&
              sortedDefinitions.length === 0 &&
              definitions.length > 0 && (
                <div className="mari-editor-empty flex flex-col items-center gap-2 py-8 text-center">
                  <Search size="1.5rem" className="text-[var(--muted-foreground)]" />
                  <p className="text-xs text-[var(--muted-foreground)]">
                    No tags match your search
                  </p>
                </div>
              )}
          </div>
        </div>
      </div>

      <TagBulkOpsDialog
        open={!!bulkOpType}
        onClose={() => setBulkOpType(null)}
        operation={bulkOpType ?? "color"}
        selectedTags={bulkSelectedTags}
        allDefinitions={definitions}
        folders={folders}
        onColor={handleBulkColor}
        onMove={handleBulkMove}
        onMerge={handleBulkMerge}
      />

      <Modal
        open={!!renameConflict}
        onClose={() => setRenameConflict(null)}
        title="Tag name conflict"
      >
        {renameConflict && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-[var(--muted-foreground)]">
              Tag{" "}
              <span className="font-medium text-[var(--foreground)]">
                {renameConflict.newName}
              </span>
              {renameConflict.existingTag.aliasedTo && (
                <>
                  {" "}→{" "}
                  <span className="font-medium text-[var(--foreground)]">
                    {allDefinitions.find((d) => d.id === renameConflict.existingTag.aliasedTo)?.name ?? renameConflict.existingTag.name}
                  </span>
                </>
              )}{" "}
              already exists.
            </p>
            <p className="text-sm text-[var(--muted-foreground)]">
              Merge instead?
            </p>
            <div className="flex justify-end gap-2">
              <button
                className="mari-btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setRenameConflict(null)}
              >
                Cancel
              </button>
              <button
                className="mari-btn-primary px-3 py-1.5 text-xs"
                onClick={() => {
                  setMergeSourceTag(renameConflict.tag);
                  setRenameConflict(null);
                }}
              >
                Merge
              </button>
            </div>
          </div>
        )}
      </Modal>

      <TagMergeDialog
        open={!!mergeSourceTag}
        onClose={() => setMergeSourceTag(null)}
        sourceTag={mergeSourceTag}
        candidates={mergeCandidates}
        onConfirm={(targetId, makeAlias) => {
          if (mergeSourceTag) {
            handleMergeTag(mergeSourceTag.id, targetId, makeAlias);
          }
        }}
      />
    </div>
  );
}
