"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { GlassPanel } from "@/shared/ui/Glass";
import { SceneLoading, Stage, ViewIntro } from "@/shared/ui/Stage";
import { stations } from "./data";
import styles from "./twin.module.css";

const TwinScene = dynamic(() => import("./TwinScene"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

export function TwinView() {
  const [selectedId, setSelectedId] = useState("A03");
  const labels = useRef<HTMLDivElement>(null);
  const station = stations.find((s) => s.id === selectedId) ?? stations[0];

  return (
    <>
      <Stage label="捷運模型 3D 場景">
        <TwinScene selectedId={selectedId} onSelect={setSelectedId} labels={labels} />
        <div ref={labels} className={styles.labelLayer} />
      </Stage>

      <ViewIntro title="捷運模型" hint="拖曳旋轉視角，滾輪縮放">
        一條虛構捷運線的 3D 示意場景。點車站，右邊會顯示它的資訊。
      </ViewIntro>

      <GlassPanel as="aside" level={2} className={styles.panel} aria-live="polite">
        <h2>{station.name}</h2>
        <dl>
          <div>
            <dt>車站代碼</dt>
            <dd>{station.id}</dd>
          </div>
          <div>
            <dt>路線</dt>
            <dd>示意捷運線</dd>
          </div>
          <div>
            <dt>列車狀態</dt>
            <dd>停靠展示中</dd>
          </div>
          <div>
            <dt>資料來源</dt>
            <dd>靜態示意資料</dd>
          </div>
        </dl>
        <p className={styles.note}>目前不是即時交通資料，之後會接上公開運輸 API。</p>
      </GlassPanel>
    </>
  );
}
