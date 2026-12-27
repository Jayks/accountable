import { useState } from "react";

import { Button } from "../../shared/ui/Button";
import { Dialog, DialogActions } from "../../shared/ui/Dialog";
import { EmptyState, ErrorPanel } from "../../shared/ui/EmptyState";
import { SkeletonRows } from "../../shared/ui/Skeleton";
import { ActivityForm } from "./ActivityForm";
import styles from "./activities.module.css";
import { useDeleteActivity, useTimeline, type ActivityEntry } from "./api";
import { TimelineEntryView } from "./TimelineEntry";

type Props = { resource: "organizations" | "contacts" | "deals"; id: number };

/** A record's timeline, newest first, with edit and delete on its activities (R6.4–R6.6). */
export function Timeline({ resource, id }: Props) {
  const timeline = useTimeline(resource, id);
  const remove = useDeleteActivity();
  const [editing, setEditing] = useState<ActivityEntry | null>(null);
  const [deleting, setDeleting] = useState<ActivityEntry | null>(null);

  if (timeline.isError) return <ErrorPanel message="The timeline couldn't load." onRetry={() => timeline.refetch()} />;
  if (!timeline.data) return <SkeletonRows rows={5} height={44} />;
  if (timeline.data.length === 0) return <EmptyState message="Nothing has happened here yet." />;

  return (
    <>
      <ol className={styles.timeline}>
        {timeline.data.map((entry) => (
          <TimelineEntryView
            key={`${entry.kind}-${entry.id}`}
            entry={entry}
            viewing={{ kind: resource, id }}
            onEdit={setEditing}
            onDelete={setDeleting}
          />
        ))}
      </ol>
      <ActivityForm open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} activity={editing} />
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this activity?"
      >
        <p style={{ marginTop: 12 }}>This can't be undone.</p>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
