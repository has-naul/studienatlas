import { FileJson, Printer, Upload } from 'lucide-react';
import type { useBackup } from '../../hooks/useSavedData';

interface ShortlistActionsProps {
  printDisabled: boolean;
  backup: ReturnType<typeof useBackup>;
}

/** Print, backup and restore. */
export function ShortlistActions({
  printDisabled,
  backup: { fileInputRef, downloadBackup, handleImportBackup },
}: ShortlistActionsProps) {
  return (
    <>
      <button
        type="button"
        onClick={() => window.print()}
        disabled={printDisabled}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] disabled:opacity-50 dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
      >
        <Printer className="h-3.5 w-3.5" />
        Print / PDF
      </button>
      <button
        type="button"
        onClick={downloadBackup}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
      >
        <FileJson className="h-3.5 w-3.5" />
        Backup JSON
      </button>
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
      >
        <Upload className="h-3.5 w-3.5" />
        Restore
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportBackup}
        className="hidden"
      />
    </>
  );
}
