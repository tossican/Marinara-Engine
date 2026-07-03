// ──────────────────────────────────────────────
// Tag Entry Row
// Compact one-line row with inline controls + expandable drawer.
// Mirrors the visual language of LorebookEntryRow.
// ──────────────────────────────────────────────
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ChevronDown,
  GitBranch,
  GripVertical,
  Square,
  Trash2,
} from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "../../lib/utils";
import type { TagDefinition, TagFolder } from "@marinara-engine/shared";

interface Props {
  tag: TagDefinition;
  folders: TagFolder[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  onRename: (newName: string) => Promise<boolean>;
  onDelete: () => void;
  onMoveToFolder: (folderId: string | null) => void;
  onColorChange: (colors: {
    fgColor?: string | null;
    bgColor?: string | null;
    borderColor?: string | null;
  }) => void;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelected?: () => void;
  onMerge?: () => void;
  onDescriptionChange?: (newDescription: string) => void;
  dragId?: string;
}

export function TagEntryRow({
  tag,
  folders,
  isExpanded,
  onToggleExpand,
  onRename,
  onDelete,
  onMoveToFolder,
  onColorChange,
  selectionMode = false,
  isSelected = false,
  onToggleSelected,
  onMerge,
  onDescriptionChange,
  dragId,
}: Props) {

  const sortable = useSortable({ id: dragId ?? "__none__", disabled: !dragId });
  const [localName, setLocalName] = useState(tag.name);
  const [localDescription, setLocalDescription] = useState(tag.description ?? "");
  const [localFgColor, setLocalFgColor] = useState(tag.fgColor);
  const [localBgColor, setLocalBgColor] = useState(tag.bgColor);
  const [localBorderColor, setLocalBorderColor] = useState(tag.borderColor);
  const [showColorPicker, setShowColorPicker] = useState(false);

  const lastSyncedRef = useRef(tag);
  useEffect(() => {
    if (lastSyncedRef.current === tag) return;
    lastSyncedRef.current = tag;
    setLocalName(tag.name);
    setLocalDescription(tag.description ?? "");
    setLocalFgColor(tag.fgColor);
    setLocalBgColor(tag.bgColor);
    setLocalBorderColor(tag.borderColor);
  }, [tag]);

  const handleNameCommit = useCallback(async () => {
    const trimmed = localName.trim();
    if (!trimmed) {
      setLocalName(tag.name);
      return;
    }
    if (trimmed !== tag.name) {
      const success = await onRename(trimmed);
      if (!success) {
        setLocalName(tag.name);
      }
    }
  }, [localName, tag.name, onRename]);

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

  const colorBoxStyle: React.CSSProperties = {};
  if (tag.bgColor) colorBoxStyle.backgroundColor = tag.bgColor;
  if (tag.borderColor) colorBoxStyle.borderColor = tag.borderColor;
  if (tag.fgColor) colorBoxStyle.color = tag.fgColor;

  const hasCustomColor = tag.bgColor || tag.fgColor || tag.borderColor;

  return (
    <div
      ref={sortable.setNodeRef}
      style={{ transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }}
      className={cn(
        "mari-editor-panel mari-editor-panel--soft group transition-all",
        isExpanded && "border-[var(--marinara-editor-border-strong)]",
      )}
    >
      {/* Row content */}
      <div className="flex items-center gap-2 px-2 py-1.5">
        {/* Drag handle */}
        <GripVertical
          size="0.875rem"
          className="shrink-0 cursor-grab text-[var(--muted-foreground)] opacity-40 hover:opacity-100"
          {...sortable.attributes}
          {...sortable.listeners}
        />

        {/* Selection checkbox (hidden unless selection mode) */}
        {selectionMode && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelected?.();
            }}
            className="shrink-0 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
            aria-label={isSelected ? "Deselect tag" : "Select tag"}
          >
            <Square size="0.875rem" className={cn(isSelected && "fill-current")} />
          </button>
        )}

        {/* Expansion arrow */}
        <button
          type="button"
          onClick={onToggleExpand}
          className="shrink-0 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
          aria-label={isExpanded ? "Collapse tag" : "Expand tag"}
        >
          <ChevronDown
            size="0.875rem"
            className={cn("transition-transform", isExpanded ? "rotate-0" : "-rotate-90")}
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
            title="Tag color"
            aria-label="Edit tag color"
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
          className={cn(
            "mari-editor-field min-w-0 flex-1 px-1 py-0.5 text-xs",
            tag.aliasedTo && "italic opacity-70",
          )}
        />

        {/* Aliased-to indicator */}
        {tag.aliasedTo && (
          <span className="shrink-0 text-[0.625rem] italic text-[var(--muted-foreground)]" title={`Aliased to ${tag.aliasedTo}`}>
            → alias
          </span>
        )}

        {/* Merge/Alias arrow button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onMerge?.()
          }}
          className="shrink-0 text-[var(--muted-foreground)] opacity-0 transition-all hover:text-[var(--foreground)] group-hover:opacity-100"
          title="Merge/Alias"
          aria-label="Merge or alias this tag"
        >
          <GitBranch size="0.8125rem" />
        </button>

        {/* Folder selector */}
        <select
          value={tag.isIgnored ? "__IGNORED__" : tag.folderId ?? ""}
          onChange={(e) => onMoveToFolder(e.target.value || null)}
          className="mari-editor-field h-7 shrink-0 appearance-none px-2 text-[0.625rem]"
          title="Move to folder"
        >
          <option value="">Root</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
          <option value="__IGNORED__">Ignored on Import</option>
        </select>

        {/* Usage count badge */}
        <span
          className={cn(
            "flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[0.625rem] font-medium",
            tag.usageCount > 0
              ? "bg-[var(--marinara-editor-accent)]/20 text-[var(--marinara-editor-accent)]"
              : "bg-[var(--muted-foreground)]/15 text-[var(--muted-foreground)]",
          )}
          title={`${tag.usageCount} item${tag.usageCount === 1 ? "" : "s"} use this tag`}
        >
          {tag.usageCount}
        </span>

        {/* Delete */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="shrink-0 text-[var(--muted-foreground)] opacity-0 transition-all hover:text-[var(--destructive)] group-hover:opacity-100"
          title="Delete tag"
          aria-label="Delete tag"
        >
          <Trash2 size="0.8125rem" />
        </button>
      </div>

      {/* Expanded drawer */}
      {isExpanded && (
        <div className="space-y-3 border-t border-[var(--marinara-editor-divider)] px-3 py-3">
          {/* Description */}
          <div>
            <label className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
              Description
            </label>
            <textarea
              value={localDescription}
              onChange={(e) => setLocalDescription(e.target.value)}
              onBlur={() => {
                if (localDescription !== (tag.description ?? "")) {
                  onDescriptionChange?.(localDescription);
                }
              }}
              placeholder="Used as tooltip where tags are displayed…"
              rows={2}
              className="mari-editor-field w-full resize-y px-3 py-2 text-xs"
            />
          </div>

          {/* Aliased by */}
          <div>
            <label className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
              Aliased by
            </label>
            <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
              {tag.usageCount > 0
                ? "Other tags aliased to this one will appear here."
                : "No tags are aliased to this tag."}
            </p>
            {/* TODO: Populate from relations query */}
          </div>

          {/* Used by */}
          <div>
            <label className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
              Used by
            </label>
            {tag.usageCount > 0 ? (
              <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                {tag.usageCount} item{tag.usageCount === 1 ? "" : "s"} use this tag.
                {/* TODO: Populate clickable item list from assignments query */}
              </p>
            ) : (
              <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                No items use this tag.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
