"use client";

import { useState } from "react";
import { GlassButton, GlassPanel } from "@/shared/ui/Glass";
import { GameSwitcher } from "../../GameSwitcher";
import { useOrbRift } from "../store/orbRiftStore";
import styles from "./orbRift.module.css";
import { DesignerPanel } from "./panel/DesignerPanel";
import { GameSettings } from "./panel/GameSettings";

type Tab = "game" | "designer";
const TABS: { id: Tab; label: string }[] = [
  { id: "game", label: "遊戲設定" },
  { id: "designer", label: "迷宮設計器" },
];

/** Settings button (top right) and the side sheet it opens. */
export function ControlPanel() {
  const open = useOrbRift((s) => s.panelOpen);
  const setOpen = useOrbRift((s) => s.setPanelOpen);
  const [tab, setTab] = useState<Tab>("game");

  return (
    <>
      <GlassButton className={styles.panelToggle} aria-expanded={open} aria-controls="orb-rift-panel" onClick={() => setOpen(!open)}>
        {open ? "關閉面板" : "設定與設計器"}
      </GlassButton>
      {open ? (
        <GlassPanel level={3} as="aside" id="orb-rift-panel" className={styles.panel} aria-label="控制面板">
          <GameSwitcher />
          <div className={styles.segmented} role="tablist" aria-label="面板分頁">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className={styles.panelBody} role="tabpanel">
            {tab === "game" ? <GameSettings /> : <DesignerPanel />}
          </div>
        </GlassPanel>
      ) : null}
    </>
  );
}
