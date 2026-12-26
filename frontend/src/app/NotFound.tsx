import { Link } from "react-router";

import styles from "./app.module.css";

export function NotFound() {
  return (
    <div className={`page ${styles.notFound}`}>
      <h1>Page not found</h1>
      <p className="muted">That address doesn't match anything in Accountable.</p>
      <Link to="/">Go to the dashboard</Link>
    </div>
  );
}
