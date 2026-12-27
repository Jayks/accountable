import { Badge, type Tone } from "../../shared/ui/Badge";
import { BY_KEY, type StageKey } from "./stages";

const TONES: Record<StageKey, Tone> = {
  new: "sea",
  qualified: "marigold",
  proposal: "coral",
  negotiation: "cerulean",
  won: "midnight",
  lost: "slate",
};

export function StageBadge({ stage }: { stage: StageKey }) {
  return <Badge tone={TONES[stage]}>{BY_KEY[stage].label}</Badge>;
}
