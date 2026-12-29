import { DetailDrawer } from '../features/details/DetailDrawer';
import { UnknownProgram } from '../features/details/UnknownProgram';
import { RequirementsModal } from '../features/details/RequirementsModal';
import { CompareModal } from '../features/shortlist/CompareModal';
import type { Dialogs as DialogState } from '../hooks/useDialogs';
import type { useShortlist } from '../hooks/useShortlist';
import type { Program, StudentProfile } from '../types';
import { ReportIssueModal } from './ReportIssueModal';
import { SuggestProgramModal } from './SuggestProgramModal';

interface DialogsProps {
  dialogs: DialogState;
  programById: Map<string, Program>;
  shortlist: ReturnType<typeof useShortlist>;
  profile: StudentProfile;
  showToast: (msg: string) => void;
}

/** All pop-ups. */
export function Dialogs({ dialogs, programById, shortlist, profile, showToast }: DialogsProps) {
  const {
    selectedProgramId,
    setSelectedProgramId,
    requirementsProgramId,
    setRequirementsProgramId,
    showCompare,
    setShowCompare,
    suggestTarget,
    setSuggestTarget,
    reportTarget,
    setReportTarget,
  } = dialogs;
  const { shortlistSet, toggleShortlist, notes, noteOf, setNote, compareIds, missingIds } = shortlist;

  const selectedProgram = selectedProgramId ? programById.get(selectedProgramId) ?? null : null;
  const requirementsProgram = requirementsProgramId
    ? programById.get(requirementsProgramId) ?? null
    : null;
  const compareList = [...compareIds]
    .map((id) => programById.get(id))
    .filter((p): p is Program => Boolean(p));

  return (
    <>
      {/* Slide-over Detail Drawer */}
      <DetailDrawer
        program={selectedProgram}
        onClose={() => setSelectedProgramId(null)}
        isSaved={selectedProgram ? shortlistSet.has(selectedProgram.id) : false}
        onToggleShortlist={toggleShortlist}
        note={selectedProgram ? notes[selectedProgram.id] ?? '' : ''}
        onNoteChange={setNote}
        onEdit={(p) => setSuggestTarget(p)}
        onReport={(p) => setReportTarget(p)}
        profile={profile}
        showToast={showToast}
      />
      {selectedProgramId && !selectedProgram && (
        <UnknownProgram
          id={selectedProgramId}
          isSaved={missingIds.includes(selectedProgramId)}
          note={noteOf(selectedProgramId)}
          onTakeOff={() => {
            toggleShortlist(selectedProgramId);
            setSelectedProgramId(null);
          }}
          onClose={() => setSelectedProgramId(null)}
        />
      )}

      {/* Requirements Pop-up Modal */}
      <RequirementsModal
        program={requirementsProgram}
        onClose={() => setRequirementsProgramId(null)}
        isSaved={requirementsProgram ? shortlistSet.has(requirementsProgram.id) : false}
        onToggleShortlist={toggleShortlist}
        onOpenFullDrawer={(p) => setSelectedProgramId(p.id)}
      />

      {/* Side-by-side Compare Modal */}
      {showCompare && compareList.length >= 2 && (
        <CompareModal programs={compareList} onClose={() => setShowCompare(false)} />
      )}

      {/* Moderated Suggest Program / Correction Modal */}
      {suggestTarget !== undefined && (
        <SuggestProgramModal
          initial={suggestTarget}
          onClose={() => setSuggestTarget(undefined)}
          onSubmittedToast={showToast}
        />
      )}

      {/* Report Issue / Feedback Modal */}
      {reportTarget !== undefined && (
        <ReportIssueModal
          initial={reportTarget}
          programs={[...programById.values()]}
          onClose={() => setReportTarget(undefined)}
          onSubmittedToast={showToast}
        />
      )}
    </>
  );
}
