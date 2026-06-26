// ──────────────────────────────────────────────
// Tag Merge / Alias Dialog
// Lets the user merge a tag into another tag, or
// alias it (keep the old tag as a redirect).
// ──────────────────────────────────────────────
import { useEffect, useMemo, useState } from "react";
import { GitBranch, ArrowRight, Link2 } from "lucide-react";
import { Modal } from "../ui/Modal";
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

  // Filter candidates by search
  const filteredCandidates = useMemo(() => {
    if (!search.trim()) return candidates;
    const q = search.toLowerCase();
    return candidates.filter((c) => c.name.toLowerCase().includes(q));
  }, [candidates, search]);

  const targetTag = candidates.find((c) => c.id === targetId) ?? null;
  const canConfirm = !!targetId && targetId !== sourceTag?.id;

  const handleConfirm = () => {
    if (!canConfirm) return;
    onConfirm(targetId, makeAlias);
    onClose();
  };

  if (!sourceTag) return null;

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
            <div
              className="h-4 w-4 shrink-0 rounded"
              style={{
                backgroundColor: sourceTag.bgColor ?? "transparent",
                borderColor: sourceTag.borderColor ?? "transparent",
                borderWidth: sourceTag.borderColor ? "1px" : "0",
                borderStyle: "solid",
              }}
            />
            <span
              className="text-sm font-medium"
              style={{
                color: sourceTag.fgColor ?? undefined,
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
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tags..."
            className="mari-editor-field mb-2 w-full px-3 py-2 text-sm"
            autoFocus
          />
          <div className="mari-editor-panel max-h-48 space-y-1 overflow-y-auto rounded-lg p-1.5">
            {filteredCandidates.length === 0 && (
              <div className="px-2 py-3 text-center text-[0.6875rem] text-[var(--muted-foreground)]">
                No tags found
              </div>
            )}
            {filteredCandidates.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                onClick={() => setTargetId(candidate.id)}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
                  targetId === candidate.id
                    ? "bg-[var(--accent)]/15 ring-1 ring-[var(--accent)]/40"
                    : "hover:bg-[var(--muted)]/30"
                }`}
              >
                <div
                  className="h-3.5 w-3.5 shrink-0 rounded"
                  style={{
                    backgroundColor: candidate.bgColor ?? "transparent",
                    borderColor: candidate.borderColor ?? "transparent",
                    borderWidth: candidate.borderColor ? "1px" : "0",
                    borderStyle: "solid",
                  }}
                />
                <span
                  className="text-xs font-medium"
                  style={{
                    color: candidate.fgColor ?? undefined,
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
            ))}
          </div>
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
