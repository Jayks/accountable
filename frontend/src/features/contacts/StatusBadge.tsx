import { Badge, type Tone } from "../../shared/ui/Badge";
import type { Status } from "./api";

const TONES: Record<Status, Tone> = { lead: "marigold", qualified: "cerulean", customer: "sea" };
export const STATUS_LABELS: Record<Status, string> = { lead: "Lead", qualified: "Qualified", customer: "Customer" };

export function StatusBadge({ status }: { status: Status }) {
  return <Badge tone={TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}
