import { Badge } from "../../shared/ui/Badge";

export function LateBadge({ label = "Late" }: { label?: string }) {
  return <Badge tone="raspberry">{label}</Badge>;
}
