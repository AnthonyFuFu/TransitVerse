import type { ReactNode } from "react";
import type { ToolId } from "../tools/types";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    width="22"
    height="22"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
);

export const toolIcons: Record<ToolId, ReactNode> = {
  select: (
    <Icon>
      <path d="M6 3.5 18.5 12l-5.6 1.4 3.3 6.1-2.4 1.3-3.3-6.1L6 19z" />
    </Icon>
  ),
  line: (
    <Icon>
      <path d="m4 20 3.5-1 11-11a1.9 1.9 0 0 0-2.7-2.7l-11 11z" />
      <path d="m14.5 6.5 3 3" />
    </Icon>
  ),
  rect: (
    <Icon>
      <rect x="4" y="6" width="16" height="12" rx="1" />
    </Icon>
  ),
  pushpull: (
    <Icon>
      <path d="M4 14.5 12 18l8-3.5M4 14.5 12 11l8 3.5" />
      <path d="M12 3v6M9.5 5.5 12 3l2.5 2.5" />
    </Icon>
  ),
  move: (
    <Icon>
      <path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5" />
    </Icon>
  ),
};

export const UndoIcon = () => (
  <Icon>
    <path d="M9 7 4.5 11.5 9 16" />
    <path d="M5 11.5h9a5 5 0 0 1 0 10h-2" />
  </Icon>
);

export const RedoIcon = () => (
  <Icon>
    <path d="m15 7 4.5 4.5L15 16" />
    <path d="M19 11.5h-9a5 5 0 0 0 0 10h2" />
  </Icon>
);
