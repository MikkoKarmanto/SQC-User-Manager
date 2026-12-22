import { Button } from "@/components/ui/button";
import { KeyRound, Loader2, ShieldCheck, X } from "lucide-react";

interface BulkActionsBarProps {
  selectedCount: number;
  visibleSelectedCount?: number;
  onGeneratePins: () => void;
  onGenerateOtps: () => void;
  onClearSelection: () => void;
  activeAction?: "pin" | "otp" | null;
}

function BulkActionsBar({
  selectedCount,
  visibleSelectedCount,
  onGeneratePins,
  onGenerateOtps,
  onClearSelection,
  activeAction = null,
}: BulkActionsBarProps) {
  if (selectedCount === 0) {
    return null;
  }

  const isProcessing = activeAction !== null;
  const hiddenCount = visibleSelectedCount !== undefined ? Math.max(0, selectedCount - visibleSelectedCount) : 0;

  return (
    <div className="sticky bottom-3 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary px-4 py-3 text-primary-foreground shadow-lg">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <span>
          {selectedCount} user{selectedCount !== 1 ? "s" : ""} selected
        </span>
        {hiddenCount > 0 && (
          <span className="rounded-full bg-primary-foreground/15 px-2 py-0.5 text-xs font-normal">
            {hiddenCount} hidden by filters
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onGeneratePins}
          disabled={isProcessing}
          title="Generate PINs for all selected users"
        >
          {activeAction === "pin" ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          {activeAction === "pin" ? "Generating PINs..." : "Generate PINs"}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onGenerateOtps}
          disabled={isProcessing}
          title="Generate OTPs for all selected users"
        >
          {activeAction === "otp" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
          {activeAction === "otp" ? "Generating OTPs..." : "Generate OTPs"}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onClearSelection}
          disabled={isProcessing}
          className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
          title="Clear selection"
        >
          <X className="h-4 w-4" />
          Clear
        </Button>
      </div>
    </div>
  );
}

export default BulkActionsBar;
