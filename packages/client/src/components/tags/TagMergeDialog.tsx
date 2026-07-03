// ──────────────────────────────────────────────
// Tag Merge / Alias Dialog
// Lets the user merge a tag into another tag, or
// alias it (keep the old tag as a redirect).
// ──────────────────────────────────────────────
import { useEffect, useMemo, useState } from "react";
import { GitBranch, ArrowRight, Link2 } from "lucide-react";
import { Modal } from "../ui/Modal";
import { SearchableDropdown } from "../ui/SearchableDropdown";
import type { TagDefinition } from "@marinara-engine/shared";

interface Props {
  open: boolean;
  onClose: () => void;
  sourceTag: TagDefinition | null;
  /** All tag definitions in the same category (excluding the source). */
  candidates: TagDefinition[];
  onConfirm: (targetTagId: string, makeAlias: boolean) => void;
}

export function TagMergeDialog({
  open,
  onClose,
  sourceTag,
  candidates,
  onConfirm,
}: Props) {
  const [targetId, setTargetId] = useState<string>("");
  const [makeAlias, setMakeAlias] = useState(false);
  const [search, setSearch] = useState("");

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setTargetId("");
      setMakeAlias(false);
      setSearch("");
    }
  }, [open]);

  const targetTag = candidates.find((c) => c.id === targetId) ?? null;
  const canConfirm = !!targetId && targetId !== sourceTag?.id;

  const handleConfirm = () => {
    if (!canConfirm) return;
    onConfirm(targetId, makeAlias);
    onClose();
  };

  if (!sourceTag) return null;

  // Custom renderer for tag items in the dropdown
  const renderTagItem = (candidate: TagDefinition, isSelected: boolean) => (
    <button
      type="button"
      title={candidate.description || undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        setTargetId(candidate.id);
        setSearch(candidate.name);
      }}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
        isSelected
          ? "bg-[var(--accent)]/15 ring-1 ring-[var(--accent)]/40"
          : "hover:bg-[var(--muted)]/30"
      }`}
    >
      <span
        className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium"
        style={{
          color: candidate.fgColor ?? undefined,
          backgroundColor: candidate.bgColor ?? "transparent",
          borderColor: candidate.borderColor ?? "transparent",
          borderWidth: candidate.borderColor ? "1px" : "0",
          borderStyle: "solid",
        }}
      >
        {candidate.name}
      </span>
      {candidate.aliasedTo && (
        <span className="text-[0.625rem] italic text-[var(--muted-foreground)]">
          → {candidate.aliasedTo}
        </span>
      )}
      <span className="ml-auto text-[0.625rem] text-[var(--muted-foreground)]">
        {candidate.usageCount} uses
      </span>
    </button>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Merge / Alias Tag"
      width="max-w-lg"
    >
      <div className="space-y-5">
        {/* Source tag display */}
        <div className="mari-editor-panel rounded-lg p-3">
          <div className="mb-1 text-[0.625rem] font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
            Source Tag
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center rounded px-1.5 py-0.5 text-sm font-medium"
              style={{
                color: sourceTag.fgColor ?? undefined,
                backgroundColor: sourceTag.bgColor ?? "transparent",
                borderColor: sourceTag.borderColor ?? "transparent",
                borderWidth: sourceTag.borderColor ? "1px" : "0",
                borderStyle: "solid",
              }}
            >
              {sourceTag.name}
            </span>
            {sourceTag.aliasedTo && (
              <span className="text-[0.625rem] italic text-[var(--muted-foreground)]">
                → {sourceTag.aliasedTo}
              </span>
            )}
          </div>
          <p className="mt-2 text-[0.6875rem] text-[var(--muted-foreground)]">
            {makeAlias
              ? "This tag will be kept as an alias redirect. Items using it will still show the old name, but it will point to the target."
              : "This tag will be permanently removed. All items using it will be reassigned to the target tag."}
          </p>
        </div>

        {/* Arrow */}
        <div className="flex justify-center">
          <ArrowRight
            size="1.25rem"
            className="rotate-90 text-[var(--muted-foreground)]"
          />
        </div>

        {/* Target tag selector */}
        <div>
          <label className="mb-1.5 block text-[0.625rem] font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
            Target Tag
          </label>
          <SearchableDropdown
            items={candidates}
            value={search}
            onChange={setSearch}
            onSelect={(item) => setTargetId(item.id)}
            selectedId={targetId}
            category={sourceTag.category}
            placeholder="Search tags..."
            renderItem={renderTagItem}
            autoFocus
          />
        </div>

        {/* Mode toggle */}
        <div className="mari-editor-panel rounded-lg p-3">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={makeAlias}
              onChange={(e) => setMakeAlias(e.target.checked)}
              className="mt-0.5"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium">
                <Link2 size="0.875rem" />
                Keep as alias (redirect)
              </div>
              <p className="mt-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">
                {makeAlias
                  ? `"${sourceTag.name}" will become an alias pointing to "${targetTag?.name ?? "the selected tag"}". The old tag name is preserved for compatibility.`
                  : `"${sourceTag.name}" will be deleted and all its assignments moved to "${targetTag?.name ?? "the selected tag"}". This cannot be undone.`}
              </p>
            </div>
          </label>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="mari-editor-button px-3 py-1.5 text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="mari-editor-button flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            <GitBranch size="0.75rem" />
            {makeAlias ? "Create Alias" : "Merge Tags"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
