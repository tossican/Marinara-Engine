// ──────────────────────────────────────────────
// Tag Bulk Operations Dialog
// Handles bulk Color, Move, and Merge operations
// on multiple selected tag definitions at once.
// ──────────────────────────────────────────────
import { useEffect, useMemo, useState } from "react";
import { Palette, MoveRight, GitBranch, Search, Check } from "lucide-react";
import { Modal } from "../ui/Modal";
import { ColorPicker } from "../ui/ColorPicker";
import type { TagDefinition, TagFolder } from "@marinara-engine/shared";

export type BulkOpType = "color" | "move" | "merge";

interface BulkColorResult {
  fgColor?: string | null;
  bgColor?: string | null;
  borderColor?: string | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  operation: BulkOpType;
  selectedTags: TagDefinition[];
  allDefinitions: TagDefinition[];
  folders: TagFolder[];
  onColor: (result: BulkColorResult) => void;
  onMove: (targetFolderId: string | null, isIgnored: boolean) => void;
  onMerge: (targetTagId: string, makeAlias: boolean) => void;
}

export function TagBulkOpsDialog({
  open,
  onClose,
  operation,
  selectedTags,
  allDefinitions,
  folders,
  onColor,
  onMove,
  onMerge,
}: Props) {
  // ── Color state ──
  const [applyFg, setApplyFg] = useState(false);
  const [applyBg, setApplyBg] = useState(false);
  const [applyBorder, setApplyBorder] = useState(false);
  const [fgColor, setFgColor] = useState("");
  const [bgColor, setBgColor] = useState("");
  const [borderColor, setBorderColor] = useState("");

  // ── Move state ──
  const [moveTarget, setMoveTarget] = useState<string>("");

  // ── Merge state ──
  const [mergeTargetId, setMergeTargetId] = useState("");
  const [makeAlias, setMakeAlias] = useState(false);
  const [mergeSearch, setMergeSearch] = useState("");

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setApplyFg(false);
      setApplyBg(false);
      setApplyBorder(false);
      setFgColor("");
      setBgColor("");
      setBorderColor("");
      setMoveTarget("");
      setMergeTargetId("");
      setMakeAlias(false);
      setMergeSearch("");
    }
  }, [open]);

  // Merge candidates: same category, not in selected set
  const selectedIds = useMemo(
    () => new Set(selectedTags.map((t) => t.id)),
    [selectedTags],
  );
  const mergeCandidates = useMemo(() => {
    if (selectedTags.length === 0) return [];
    const category = selectedTags[0].category;
    let candidates = allDefinitions.filter(
      (d) => d.category === category && !selectedIds.has(d.id),
    );
    if (mergeSearch.trim()) {
      const q = mergeSearch.toLowerCase();
      candidates = candidates.filter((c) =>
        c.name.toLowerCase().includes(q),
      );
    }
    return candidates;
  }, [allDefinitions, selectedIds, selectedTags, mergeSearch]);

  const canConfirm =
    operation === "color"
      ? applyFg || applyBg || applyBorder
      : operation === "move"
        ? true
        : operation === "merge"
          ? !!mergeTargetId && selectedTags.length > 0
          : false;

  const handleConfirm = () => {
    if (!canConfirm) return;
    if (operation === "color") {
      const result: BulkColorResult = {};
      if (applyFg) result.fgColor = fgColor || null;
      if (applyBg) result.bgColor = bgColor || null;
      if (applyBorder) result.borderColor = borderColor || null;
      onColor(result);
    } else if (operation === "move") {
      if (moveTarget === "__IGNORED__") {
        onMove(null, true);
      } else if (moveTarget === "__ROOT__" || moveTarget === "") {
        onMove(null, false);
      } else {
        onMove(moveTarget, false);
      }
    } else if (operation === "merge") {
      onMerge(mergeTargetId, makeAlias);
    }
    onClose();
  };

  const title =
    operation === "color"
      ? `Bulk Color — ${selectedTags.length} tags`
      : operation === "move"
        ? `Bulk Move — ${selectedTags.length} tags`
        : `Bulk Merge — ${selectedTags.length} tags`;

  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-lg">
      <div className="space-y-4">
        {/* ── Selected tags summary ── */}
        <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-2.5">
          <p className="mb-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
            Selected tags
          </p>
          <div className="flex flex-wrap gap-1">
            {selectedTags.slice(0, 10).map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[0.625rem]"
              >
                {tag.fgColor && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: tag.fgColor }}
                  />
                )}
                {tag.name}
              </span>
            ))}
            {selectedTags.length > 10 && (
              <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                +{selectedTags.length - 10} more
              </span>
            )}
          </div>
        </div>

        {/* ── Color operation ── */}
        {operation === "color" && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--muted-foreground)]">
              Check the fields you want to apply, then pick a color. Unchecked
              fields will be left unchanged.
            </p>

            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={applyFg}
                  onChange={(e) => setApplyFg(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                />
                <span className="text-xs font-medium">Text Color</span>
              </label>
              {applyFg && (
                <ColorPicker
                  value={fgColor}
                  onChange={setFgColor}
                  label="Foreground / Text"
                  compact
                />
              )}
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={applyBg}
                  onChange={(e) => setApplyBg(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                />
                <span className="text-xs font-medium">Background Color</span>
              </label>
              {applyBg && (
                <ColorPicker
                  value={bgColor}
                  onChange={setBgColor}
                  label="Background"
                  compact
                />
              )}
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={applyBorder}
                  onChange={(e) => setApplyBorder(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                />
                <span className="text-xs font-medium">Border Color</span>
              </label>
              {applyBorder && (
                <ColorPicker
                  value={borderColor}
                  onChange={setBorderColor}
                  label="Border"
                  compact
                />
              )}
            </div>
          </div>
        )}

        {/* ── Move operation ── */}
        {operation === "move" && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--muted-foreground)]">
              Move all selected tags to a folder. Tags already in the target
              will not be affected.
            </p>
            <div className="space-y-1.5">
              <label className="block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                Target
              </label>
              <select
                value={moveTarget}
                onChange={(e) => setMoveTarget(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--primary)]/50"
              >
                <option value="__ROOT__">Root (no folder)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
                <option value="__IGNORED__">Ignored on Import</option>
              </select>
            </div>
          </div>
        )}

        {/* ── Merge operation ── */}
        {operation === "merge" && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--muted-foreground)]">
              Merge all selected tags into a single target tag. The selected
              tags will be deleted (or kept as aliases) and all their
              assignments will be reassigned to the target.
            </p>

            {/* Search */}
            <div className="relative">
              <Search
                size="0.75rem"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
              />
              <input
                value={mergeSearch}
                onChange={(e) => setMergeSearch(e.target.value)}
                placeholder="Search target tag…"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-[var(--primary)]/50"
              />
            </div>

            {/* Candidate list */}
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-[var(--border)] p-1.5">
              {mergeCandidates.length === 0 && (
                <p className="py-4 text-center text-[0.6875rem] text-[var(--muted-foreground)]">
                  No candidates found
                </p>
              )}
              {mergeCandidates.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setMergeTargetId(c.id)}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                    mergeTargetId === c.id
                      ? "bg-[var(--accent)] text-[var(--foreground)]"
                      : "hover:bg-[var(--accent)]/50"
                  }`}
                >
                  {c.fgColor && (
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: c.fgColor }}
                    />
                  )}
                  <span className="flex-1 truncate">{c.name}</span>
                  {mergeTargetId === c.id && (
                    <Check size="0.75rem" className="shrink-0 text-[var(--primary)]" />
                  )}
                </button>
              ))}
            </div>

            {/* Alias toggle */}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={makeAlias}
                onChange={(e) => setMakeAlias(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--primary)]"
              />
              <span className="text-xs">
                Keep selected tags as aliases (redirects)
              </span>
            </label>
          </div>
        )}

        {/* ── Actions ── */}
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] transition-colors hover:bg-[var(--primary)]/90 disabled:opacity-40"
          >
            {operation === "color" && <Palette size="0.75rem" />}
            {operation === "move" && <MoveRight size="0.75rem" />}
            {operation === "merge" && <GitBranch size="0.75rem" />}
            Confirm
          </button>
        </div>
      </div>
    </Modal>
  );
}
