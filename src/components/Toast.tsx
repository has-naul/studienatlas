export function Toast({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-5 right-5 z-50 rounded-lg bg-[#101828] px-4 py-2.5 text-xs font-semibold text-white shadow-lg dark:bg-[#EEF2F7] dark:text-[#0E1520]"
    >
      {message}
    </div>
  );
}
