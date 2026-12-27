import { NavLink } from "react-router";

import { GlobalSearch } from "../features/search/GlobalSearch";
import styles from "./app.module.css";

const TABS = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/organizations", label: "Organizations" },
  { to: "/contacts", label: "Contacts" },
  { to: "/deals", label: "Deals" },
  { to: "/pipeline", label: "Pipeline" },
];

export function TopBar() {
  return (
    <header className={styles.bar}>
      <NavLink to="/" className={styles.brand} aria-label="Accountable home">
        <span className={styles.mark} aria-hidden="true">
          <i />
        </span>
        Accountable
      </NavLink>
      <nav className={styles.tabs} aria-label="Sections">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `${styles.tab} ${isActive ? styles.active : ""}`}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <div className={styles.search}>
        <GlobalSearch />
      </div>
    </header>
  );
}
