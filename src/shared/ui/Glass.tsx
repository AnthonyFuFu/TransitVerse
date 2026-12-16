import Link from "next/link";
import type { ComponentProps, ElementType, ReactNode } from "react";
import styles from "./glass.module.css";

export type GlassLevel = 1 | 2 | 3;

const levelClass: Record<GlassLevel, string> = {
  1: styles.level1,
  2: styles.level2,
  3: styles.level3,
};

/** Class names for the glass material, for components that need their own shape. */
export function glassClass(level: GlassLevel = 1) {
  return `${styles.glass} ${levelClass[level]}`;
}

type GlassPanelProps = {
  level?: GlassLevel;
  as?: ElementType;
  className?: string;
  children: ReactNode;
} & Omit<ComponentProps<"div">, "className" | "children">;

export function GlassPanel({
  level = 2,
  as: Tag = "div",
  className = "",
  children,
  ...rest
}: GlassPanelProps) {
  return (
    <Tag className={`${glassClass(level)} ${styles.panel} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

type ButtonVariant = "glass" | "signal";

function buttonClass(variant: ButtonVariant, className = "") {
  const look =
    variant === "signal"
      ? styles.buttonSignal
      : `${glassClass(1)} ${styles.buttonGlass}`;
  return `${styles.button} ${look} ${className}`;
}

type GlassButtonProps = {
  variant?: ButtonVariant;
} & ComponentProps<"button">;

export function GlassButton({
  variant = "glass",
  className,
  type = "button",
  ...rest
}: GlassButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...rest} />;
}

type GlassLinkProps = {
  variant?: ButtonVariant;
} & ComponentProps<typeof Link>;

export function GlassLink({ variant = "glass", className, ...rest }: GlassLinkProps) {
  return <Link className={buttonClass(variant, className)} {...rest} />;
}
