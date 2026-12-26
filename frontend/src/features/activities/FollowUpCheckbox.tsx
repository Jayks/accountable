import { useSetFollowUp } from "./api";

type Props = { activityId: number; done: boolean; description: string };

/** Mark a follow-up done, or undone, and save at once (R6.8). */
export function FollowUpCheckbox({ activityId, done, description }: Props) {
  const set = useSetFollowUp();
  return (
    <input
      type="checkbox"
      checked={done}
      disabled={set.isPending}
      aria-label={`${done ? "Mark follow-up not done" : "Mark follow-up done"}: ${description}`}
      onChange={(e) => set.mutate({ id: activityId, done: e.target.checked })}
      style={{ width: 18, height: 18, accentColor: "var(--ink)", cursor: "pointer", flex: "none" }}
    />
  );
}
