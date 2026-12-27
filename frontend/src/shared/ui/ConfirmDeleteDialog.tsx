import { plural } from "../format";
import { Button } from "./Button";
import { Dialog, DialogActions } from "./Dialog";
import styles from "./ui.module.css";

export type DeletePreview = { contacts?: number; deals?: number; activities?: number };

/** The lines of the delete dialog: only the ones that apply, with real counts (R9.1). */
export function consequenceLines(kind: "organization" | "contact" | "deal", preview: DeletePreview): string[] {
  const lines: string[] = [];
  const contacts = preview.contacts ?? 0;
  const deals = preview.deals ?? 0;
  const activities = preview.activities ?? 0;
  if (kind === "organization" && (contacts > 0 || deals > 0)) {
    const parts = [contacts > 0 && plural(contacts, "contact"), deals > 0 && plural(deals, "deal")].filter(Boolean);
    lines.push(`${parts.join(" and ")} will be left with no organization.`);
  }
  if (kind === "contact" && deals > 0) lines.push(`${plural(deals, "deal")} will be left with no main contact.`);
  if (activities > 0)
    lines.push(
      `${plural(activities, "activity", "activities")} will be deleted because they're linked to nothing else.`,
    );
  lines.push("This can't be undone.");
  return lines;
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: "organization" | "contact" | "deal";
  name: string;
  preview: DeletePreview | undefined;
  onConfirm: () => void;
  busy?: boolean;
  /** Shown instead of the consequences when the preview couldn't load; Delete stays off. */
  error?: string | null;
};

export function ConfirmDeleteDialog({ open, onOpenChange, kind, name, preview, onConfirm, busy, error }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`Delete ${name}?`}>
      <div className={styles.consequences}>
        {error ? (
          <p role="alert">{error}</p>
        ) : preview ? (
          consequenceLines(kind, preview).map((line) => <p key={line}>{line}</p>)
        ) : (
          <p className="muted">Checking what this affects…</p>
        )}
      </div>
      <DialogActions>
        <Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button variant="destructive" onClick={onConfirm} disabled={!preview || !!error || busy}>
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}
