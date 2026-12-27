// Stage constants. The backend's copy is backend/app/crm/stages.py.

export type StageKey = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";

export type Stage = {
  key: StageKey;
  label: string;
  probability: number;
  isOpen: boolean;
  /** Fill, chart marks and large text. */
  color: string;
  /** The same color as small text on light backgrounds. */
  text: string;
  tint: string;
};

export const STAGES: Stage[] = [
  {
    key: "new",
    label: "New",
    probability: 10,
    isOpen: true,
    color: "#06D6A0",
    text: "#037C5C",
    tint: "var(--tint-sea-green)",
  },
  {
    key: "qualified",
    label: "Qualified",
    probability: 25,
    isOpen: true,
    color: "#FFC145",
    text: "#896825",
    tint: "var(--tint-marigold)",
  },
  {
    key: "proposal",
    label: "Proposal",
    probability: 50,
    isOpen: true,
    color: "#F78C6B",
    text: "#A05A45",
    tint: "var(--tint-coral)",
  },
  {
    key: "negotiation",
    label: "Negotiation",
    probability: 75,
    isOpen: true,
    color: "#118AB2",
    text: "#0E7699",
    tint: "var(--tint-cerulean)",
  },
  {
    key: "won",
    label: "Won",
    probability: 100,
    isOpen: false,
    color: "#073B4C",
    text: "#073B4C",
    tint: "var(--tint-midnight)",
  },
  {
    key: "lost",
    label: "Lost",
    probability: 0,
    isOpen: false,
    color: "#9AAEB4",
    text: "#4F6D78",
    tint: "var(--tint-slate)",
  },
];

export const OPEN_STAGES = STAGES.filter((s) => s.isOpen);
export const BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<StageKey, Stage>;

export const stageLabel = (key: string) => BY_KEY[key as StageKey]?.label ?? key;
export const usualProbability = (key: StageKey) => BY_KEY[key].probability;
export const isOpenStage = (key: string) => BY_KEY[key as StageKey]?.isOpen ?? false;
