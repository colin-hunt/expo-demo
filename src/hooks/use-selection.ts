import { useCallback, useMemo, useState } from "react";

/**
 * Edit mode for a list: whether it is on, and which rows are picked.
 *
 * Selection is keyed by the row's own id, not by its index, so a search
 * narrowing the list underneath does not silently re-point the selection at
 * different rows. Leaving edit mode always clears it — a selection that
 * survived being dismissed would make the next Delete act on rows the user has
 * long since stopped looking at.
 */
export function useSelection<T extends string>(): {
  editing: boolean;
  selected: Set<T>;
  count: number;
  isSelected: (id: T) => boolean;
  toggle: (id: T) => void;
  selectAll: (ids: T[]) => void;
  clear: () => void;
  start: () => void;
  stop: () => void;
} {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<T>>(() => new Set());

  const toggle = useCallback((id: T) => {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /** Selects everything visible, or clears if everything already is. */
  const selectAll = useCallback((ids: T[]) => {
    setSelected((cur) => (ids.every((id) => cur.has(id)) ? new Set() : new Set(ids)));
  }, []);

  const clear = useCallback(() => setSelected(new Set()), []);

  const start = useCallback(() => setEditing(true), []);

  const stop = useCallback(() => {
    setEditing(false);
    setSelected(new Set());
  }, []);

  const isSelected = useCallback((id: T) => selected.has(id), [selected]);

  return useMemo(
    () => ({
      editing,
      selected,
      count: selected.size,
      isSelected,
      toggle,
      selectAll,
      clear,
      start,
      stop,
    }),
    [editing, selected, isSelected, toggle, selectAll, clear, start, stop]
  );
}
