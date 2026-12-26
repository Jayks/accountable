import type { ReactNode } from "react";

import styles from "./ui.module.css";

type Props = {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  hint?: string;
  /** A gap left by a delete: the field is marked until it is filled (R5.6). */
  gap?: string;
  children: ReactNode;
};

export function Field({ label, htmlFor, required, error, hint, gap, children }: Props) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={htmlFor}>
        {label}
        {required && (
          <span className={styles.required} aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {gap && !error && <span className={styles.gap}>{gap}</span>}
      {hint && !error && <span className={styles.hint}>{hint}</span>}
      {error && (
        <span className={styles.error} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
