import { useEffect, useState } from "react";

import { Button } from "../../shared/ui/Button";
import { Dialog, DialogActions } from "../../shared/ui/Dialog";
import { Field } from "../../shared/ui/Field";

type Props = {
  open: boolean;
  /** Called with the reason, which may be blank. */
  onConfirm: (reason: string) => void;
  /** Cancel puts the card, or the stage field, back (concern 9). */
  onCancel: () => void;
  initialReason?: string;
};

export function LostReasonDialog({ open, onConfirm, onCancel, initialReason = "" }: Props) {
  const [reason, setReason] = useState(initialReason);
  useEffect(() => {
    if (open) setReason(initialReason);
  }, [open, initialReason]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()} title="Mark as lost">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onConfirm(reason.trim());
        }}
      >
        <div style={{ marginTop: 16 }}>
          <Field label="Why was it lost? (optional)" htmlFor="lost-reason">
            <textarea id="lost-reason" className="textarea" value={reason} maxLength={5000} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
        <DialogActions>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary">
            Mark as lost
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
