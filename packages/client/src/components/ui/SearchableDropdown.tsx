// ──────────────────────────────────────────────
// Reusable searchable dropdown / combobox
// Renders a text input with a popover list of
// filterable items. Supports focus/blur toggling,
// keyboard navigation, and custom item rendering.
// ──────────────────────────────────────────────
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * Minimal contract every item must satisfy.
 * Consumers can extend this with any extra fields.
 */
export interface SearchableItem {
  id: string;
  name: string;
  /** Shown as a tooltip on hover (if present). */
  description?: string;
  /** Category label — used when the `category` prop is set on the dropdown. */
  category?: string;
}

export interface SearchableDropdownProps<T extends SearchableItem> {
  /** Full list of candidates (unfiltered). */
  items: T[];
  /** Current value of the search input. */
  value: string;
  /** Called when the search text changes. */
  onChange: (value: string) => void;
  /** Called when an item is selected from the dropdown. */
  onSelect: (item: T) => void;
  /** ID of the currently-selected item (for highlight). */
  selectedId?: string | null;
  /** Placeholder text for the input. */
  placeholder?: string;
  /** Custom renderer for each dropdown item. */
  renderItem?: (item: T, isSelected: boolean) => ReactNode;
  /** Whether to auto-focus the input on mount. */
  autoFocus?: boolean;
  /** Additional class names for the wrapper div. */
  className?: string;
  /** Maximum visible rows before scrolling (controls max-height). Default 5. */
  maxVisibleRows?: number;
  /** If set, only show items whose `category` matches this value. */
  category?: string;
  /** Whether the dropdown is currently open (controlled mode). */
  open?: boolean;
  /** Called when the dropdown open state changes (controlled mode). */
  onOpenChange?: (open: boolean) => void;
}

/** Approximate row height in px — used to compute dropdown max-height. */
const ROW_HEIGHT = 32;

export function SearchableDropdown<T extends SearchableItem>({
  items,
  value,
  onChange,
  onSelect,
  selectedId = null,
  placeholder = "Search...",
  renderItem,
  autoFocus = false,
  className = "",
  maxVisibleRows = 5,
  category,
  open: controlledOpen,
  onOpenChange,
}: SearchableDropdownProps<T>) {
  // ── Internal open state (uncontrolled mode) ──
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const dropdownOpen = isControlled ? controlledOpen! : internalOpen;
  const setDropdownOpen = useCallback(
    (v: boolean) => {
      if (isControlled) onOpenChange?.(v);
      else setInternalOpen(v);
    },
    [isControlled, onOpenChange],
  );

  // ── Keyboard navigation ──
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);

  // Filter candidates by category and search text
  const filtered = useMemo(() => {
    let result = items;
    if (category) result = result.filter((c) => c.category === category);
    if (value.trim()) {
      const q = value.toLowerCase();
      result = result.filter((c) => c.name.toLowerCase().includes(q));
    }
    return result;
  }, [items, value, category]);

  // Reset highlight when filtered list changes
  useEffect(() => {
    setHighlightIndex(-1);
  }, [filtered.length]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (highlightIndex < 0 || !listRef.current) return;
    const child = listRef.current.children[highlightIndex] as HTMLElement;
    child?.scrollIntoView({ block: "nearest" });
  }, [highlightIndex]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!dropdownOpen) return;

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setHighlightIndex((i) =>
            i < filtered.length - 1 ? i + 1 : i,
          );
          break;
        case "ArrowUp":
          e.preventDefault();
          setHighlightIndex((i) => (i > 0 ? i - 1 : 0));
          break;
        case "Enter":
          e.preventDefault();
          if (highlightIndex >= 0 && highlightIndex < filtered.length) {
            const item = filtered[highlightIndex];
            onSelect(item);
            onChange(item.name);
            setDropdownOpen(false);
          }
          break;
        case "Escape":
          e.preventDefault();
          setDropdownOpen(false);
          break;
      }
    },
    [dropdownOpen, filtered, highlightIndex, onSelect, onChange, setDropdownOpen],
  );

  const showDropdown = dropdownOpen && value.trim().length > 0;
  const dropdownMaxHeight = ROW_HEIGHT * maxVisibleRows;

  // Default item renderer
  const defaultRenderItem = (item: T, isSelected: boolean) => (
    <button
      type="button"
      title={item.description || undefined}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onSelect(item);
        onChange(item.name);
        setDropdownOpen(false);
      }}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
        isSelected
          ? "bg-[var(--accent)]/15 ring-1 ring-[var(--accent)]/40"
          : "hover:bg-[var(--muted)]/30"
      }`}
    >
      <span className="text-xs font-medium">{item.name}</span>
    </button>
  );

  return (
    <div className={`relative ${className}`}>
      <input
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setDropdownOpen(true);
        }}
        onFocus={() => {
          if (value.trim()) setDropdownOpen(true);
        }}
        onBlur={() => {
          setTimeout(() => setDropdownOpen(false), 150);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="mari-editor-field w-full px-3 py-2 text-sm"
        autoFocus={autoFocus}
      />
      {showDropdown && (
        <div
          ref={listRef}
          className="absolute left-0 right-0 top-full z-50 mt-1 mari-editor-panel overflow-y-auto rounded-lg p-1.5 shadow-lg"
          style={{ maxHeight: `${dropdownMaxHeight}px` }}
        >
          {filtered.length === 0 ? (
            <div className="px-2 py-3 text-center text-[0.6875rem] text-[var(--muted-foreground)]">
              No results found
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = selectedId === item.id;
              const isHighlighted = idx === highlightIndex;
              return (
                <div
                  key={item.id}
                  title={item.description || undefined}
                  className={isHighlighted && !isSelected ? "bg-[var(--muted)]/20 rounded-md" : ""}
                >
                  {renderItem
                    ? renderItem(item, isSelected)
                    : defaultRenderItem(item, isSelected)}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
