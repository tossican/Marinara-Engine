// ──────────────────────────────────────────────
// Tag Folder Row
// Header for a collapsible folder of tags. Mirrors the visual
// language of LorebookFolderRow (compact, drag handle, inline
// rename, hover-revealed delete, folder selector for nesting).
// ──────────────────────────────────────────────
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { ChevronDown, GripVertical, Trash2 } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "../../lib/utils";
import { canReparentTagFolder } from "@marinara-engine/shared";
import type { TagFolder } from "@marinara-engine/shared";

interface Props {
  folder: TagFolder;
  /** Number of tags currently inside this folder (for the count badge). */
  tagCount: number;
  /** UI-only collapse state — owned by the parent editor. */
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  /** All folders in this category — builds the parent picker + validates moves. */
  allFolders: TagFolder[];
  onRename: (newName: string) => void;
  onMove: (parentFolderId: string | null) => void;
  onDelete: () => void;
  onColorChange: (colors: {
    fgColor?: string | null;
    bgColor?: string | null;
    borderColor?: string | null;
  }) => void;
  /** Sortable drag ID — when provided, the drag handle becomes active. */
  dragId?: string;
}

export function TagFolderRow({
  folder,
  tagCount,
  isCollapsed,
  onToggleCollapse,
  allFolders,
  onRename,
  onMove,
  onDelete,
  onColorChange,
  dragId,
}: Props) {
  const sortable = useSortable({
    id: dragId ?? "__none__",
    disabled: !dragId,
  });
  const [localName, setLocalName] = useState(folder.name);
  const [localFgColor, setLocalFgColor] = useState(folder.fgColor);
  const [localBgColor, setLocalBgColor] = useState(folder.bgColor);
  const [localBorderColor, setLocalBorderColor] = useState(folder.borderColor);
  const [showColorPicker, setShowColorPicker] = useState(false);

  const lastSyncedRef = useRef(folder);
  useEffect(() => {
    if (lastSyncedRef.current === folder) return;
    lastSyncedRef.current = folder;
    setLocalName(folder.name);
    setLocalFgColor(folder.fgColor);
    setLocalBgColor(folder.bgColor);
    setLocalBorderColor(folder.borderColor);
  }, [folder]);

  const handleNameCommit = useCallback(() => {
    const trimmed = localName.trim();
    if (!trimmed) {
      setLocalName(folder.name);
      return;
    }
    if (trimmed !== folder.name) {
      onRename(trimmed);
    }
  }, [localName, folder.name, onRename]);

  const handleColorInput = useCallback(
    (field: "fgColor" | "bgColor" | "borderColor", value: string) => {
      const normalized = value.trim() || null;
      if (field === "fgColor") setLocalFgColor(normalized);
      if (field === "bgColor") setLocalBgColor(normalized);
      if (field === "borderColor") setLocalBorderColor(normalized);
    },
    [],
  );

  const handleColorCommit = useCallback(() => {
    onColorChange({
      fgColor: localFgColor,
      bgColor: localBgColor,
      borderColor: localBorderColor,
    });
    setShowColorPicker(false);
  }, [localFgColor, localBgColor, localBorderColor, onColorChange]);

  const handleClearColor = useCallback(() => {
    setLocalFgColor(null);
    setLocalBgColor(null);
    setLocalBorderColor(null);
    onColorChange({ fgColor: null, bgColor: null, borderColor: null });
    setShowColorPicker(false);
  }, [onColorChange]);

  // Valid parents only: same category, not this folder, not one of its own
  // descendants — so the picker can never offer a move that would cycle.
  const parentOptions = allFolders.filter(
    (candidate) =>
      candidate.id !== folder.id &&
      canReparentTagFolder(allFolders, folder.id, candidate.id).ok,
  );

  const colorBoxStyle: React.CSSProperties = {};
  if (folder.bgColor) colorBoxStyle.backgroundColor = folder.bgColor;
  if (folder.borderColor) colorBoxStyle.borderColor = folder.borderColor;
  if (folder.fgColor) colorBoxStyle.color = folder.fgColor;

  const hasCustomColor = folder.bgColor || folder.fgColor || folder.borderColor;

  return (
    <div
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className={cn(
        "mari-editor-panel mari-editor-panel--soft group transition-all",
        !isCollapsed && "border-[var(--marinara-editor-border-strong)]",
      )}
    >
      <div className="flex items-center gap-2 px-2 py-1.5">
        {/* Drag handle */}
        <GripVertical
          size="0.875rem"
          className="shrink-0 cursor-grab text-[var(--muted-foreground)] opacity-40 hover:opacity-100"
          {...sortable.attributes}
          {...sortable.listeners}
        />

        {/* Collapse/expand chevron */}
        <button
          type="button"
          onClick={onToggleCollapse}
          className="shrink-0 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
          aria-label={isCollapsed ? "Expand folder" : "Collapse folder"}
        >
          <ChevronDown
            size="0.875rem"
            className={cn("transition-transform", isCollapsed ? "-rotate-90" : "rotate-0")}
          />
        </button>

        {/* Colored box — opens color picker popover */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowColorPicker((s) => !s);
            }}
            className={cn(
              "h-5 w-5 rounded-md border-2 transition-all hover:scale-110",
              !hasCustomColor && "border-[var(--marinara-editor-border-strong)]",
            )}
            style={colorBoxStyle}
            title="Folder color"
            aria-label="Edit folder color"
          />
          {showColorPicker && (
            <div
              className="absolute left-0 top-7 z-50 w-56 rounded-xl border border-[var(--marinara-editor-border-strong)] bg-[var(--marinara-editor-control-bg)] p-3 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <label className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                Background
              </label>
              <input
                type="color"
                value={localBgColor ?? "#000000"}
                onChange={(e) => handleColorInput("bgColor", e.target.value)}
                className="mb-2 h-7 w-full cursor-pointer rounded-lg border border-[var(--marinara-editor-border-strong)] bg-transparent"
              />
              <label className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                Foreground
              </label>
              <input
                type="color"
                value={localFgColor ?? "#ffffff"}
                onChange={(e) => handleColorInput("fgColor", e.target.value)}
                className="mb-2 h-7 w-full cursor-pointer rounded-lg border border-[var(--marinara-editor-border-strong)] bg-transparent"
              />
              <label className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                Border
              </label>
              <input
                type="color"
                value={localBorderColor ?? "#000000"}
                onChange={(e) => handleColorInput("borderColor", e.target.value)}
                className="mb-3 h-7 w-full cursor-pointer rounded-lg border border-[var(--marinara-editor-border-strong)] bg-transparent"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearColor}
                  className="mari-editor-action mari-editor-action--compact flex-1 px-2 py-1 text-[0.625rem]"
                >
                  None
                </button>
                <button
                  type="button"
                  onClick={handleColorCommit}
                  className="mari-editor-action mari-editor-action--primary mari-editor-action--compact flex-1 px-2 py-1 text-[0.625rem]"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Inline-editable name */}
        <input
          type="text"
          value={localName}
          onChange={(e) => setLocalName(e.target.value)}
          onBlur={handleNameCommit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              (e.target as HTMLInputElement).blur();
            }
          }}
          className="mari-editor-field min-w-0 flex-1 px-1 py-0.5 text-xs font-medium"
        />

        {/* Folder selector for nesting */}
        {parentOptions.length > 0 && (
          <select
            value={folder.parentFolderId ?? ""}
            onChange={(e) => onMove(e.target.value || null)}
            className="mari-editor-field h-7 shrink-0 appearance-none px-2 text-[0.625rem]"
            title="Move to parent folder"
          >
            <option value="">Root</option>
            {parentOptions.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}

        {/* Tag count badge */}
        <span
          className={cn(
            "flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[0.625rem] font-medium",
            tagCount > 0
              ? "bg-[var(--marinara-editor-accent)]/20 text-[var(--marinara-editor-accent)]"
              : "bg-[var(--muted-foreground)]/15 text-[var(--muted-foreground)]",
          )}
          title={`${tagCount} tag${tagCount === 1 ? "" : "s"} in this folder`}
        >
          {tagCount}
        </span>

        {/* Delete */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="shrink-0 text-[var(--muted-foreground)] opacity-0 transition-all hover:text-[var(--destructive)] group-hover:opacity-100"
          title="Delete folder"
          aria-label="Delete folder"
        >
          <Trash2 size="0.8125rem" />
        </button>
      </div>
    </div>
  );
}
