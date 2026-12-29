import { useState } from 'react';
import type { Program } from '../types';
import { useProgramLink } from './useProgramLink';

/** Which pop-ups are open. */
export function useDialogs() {
  const [selectedProgramId, setSelectedProgramId] = useProgramLink();
  const [requirementsProgramId, setRequirementsProgramId] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  // undefined = closed, null = suggest a new program, a program = suggest a correction
  const [suggestTarget, setSuggestTarget] = useState<Program | null | undefined>(undefined);
  const [showReportModal, setShowReportModal] = useState(false);

  return {
    selectedProgramId,
    setSelectedProgramId,
    requirementsProgramId,
    setRequirementsProgramId,
    showCompare,
    setShowCompare,
    suggestTarget,
    setSuggestTarget,
    showReportModal,
    setShowReportModal,
  };
}

export type Dialogs = ReturnType<typeof useDialogs>;
