import type { ReactNode } from "react";

import { Button } from "./Button";
import styles from "./ui.module.css";

export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className={styles.state}>
      <p>{message}</p>
      {action}
    </div>
  );
}

export function ErrorPanel({
  message = "This page couldn't load.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className={styles.state} role="alert">
      <p>{message}</p>
      {onRetry && <Button onClick={onRetry}>Retry</Button>}
    </div>
  );
}
