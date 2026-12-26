import { Search } from "lucide-react";

export function GlobalSearch() {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, width: 340, height: 40, borderRadius: 999, background: "var(--page)", padding: "0 16px", color: "var(--ink-muted)" }}>
      <Search size={16} aria-hidden="true" />
      <input
        aria-label="Search organizations, contacts and deals"
        placeholder="Search organizations, contacts and deals"
        style={{ border: 0, background: "transparent", font: "inherit", color: "var(--ink)", flex: 1, outline: "none" }}
      />
    </label>
  );
}
