import type { ReactNode } from "react";
import { GlassPanel } from "./Glass";
import styles from "./shell.module.css";

/** Full-viewport layer that holds a view's 3D canvas. */
export function Stage({ children, label }: { children: ReactNode; label: string }) {
  return (
    <section className={styles.stage} aria-label={label}>
      {children}
    </section>
  );
}

/** Placeholder shown while a scene's JavaScript loads asynchronously. */
export function SceneLoading({ text = "正在載入 3D 場景" }: { text?: string }) {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.loadingPulse}>{text}</span>
    </div>
  );
}

/** Title card floating at the top-left of an experience view. */
export function ViewIntro({
  title,
  children,
  hint,
  actions,
}: {
  title: string;
  children?: ReactNode;
  hint?: string;
  /** Controls under the text (links, toggles). */
  actions?: ReactNode;
}) {
  return (
    <GlassPanel level={2} className={styles.intro}>
      <h1>{title}</h1>
      {children ? <p>{children}</p> : null}
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      {actions ? <div className={styles.introActions}>{actions}</div> : null}
    </GlassPanel>
  );
}
