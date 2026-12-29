import { useMemo, useRef, useState } from 'react';
import { useClickOutside } from '../../hooks/useClickOutside';
import { useSavedState } from '../../hooks/useSavedData';
import type { ToggleableColumnId } from './ProgramTable';

export function useColumns() {
  const [hiddenColumnIds, setHiddenColumnIds] = useSavedState<ToggleableColumnId[]>(
    'hiddenColumns',
    []
  );
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const columnsMenuRef = useRef<HTMLDivElement>(null);
  useClickOutside(columnsMenuRef, columnsMenuOpen, () => setColumnsMenuOpen(false));

  const hiddenColumnSet = useMemo(() => new Set(hiddenColumnIds), [hiddenColumnIds]);

  const toggleColumn = (id: ToggleableColumnId) => {
    setHiddenColumnIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const showAllColumns = () => setHiddenColumnIds([]);

  return {
    hiddenColumnIds,
    hiddenColumnSet,
    toggleColumn,
    showAllColumns,
    columnsMenuOpen,
    setColumnsMenuOpen,
    columnsMenuRef,
  };
}

export type Columns = ReturnType<typeof useColumns>;
