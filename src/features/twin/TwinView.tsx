"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { GlassPanel } from "@/shared/ui/Glass";
import { SceneLoading, Stage, ViewIntro } from "@/shared/ui/Stage";
import { loadCity, type CityData } from "./city/types";
import { prepareLines, type Line } from "./transit/lines";
import { nextArrivals } from "./transit/simulate";
import type { TrainState } from "./transit/types";
import { useTransit } from "./transit/useTransit";
import type { Selection } from "./TwinScene";
import styles from "./twin.module.css";

const TwinScene = dynamic(() => import("./TwinScene"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

/**
 * Whole-second clock for the panel (the 3D scene animates on its own). An
 * external store keeps `Date.now()` out of render during prerendering.
 */
const subscribeClock = (onTick: () => void) => {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
};
const useNow = () =>
  useSyncExternalStore(
    subscribeClock,
    () => Math.floor(Date.now() / 1000),
    () => 0,
  );

const mmss = (sec: number) => (sec < 60 ? `${Math.round(sec)} 秒` : `${Math.floor(sec / 60)} 分 ${Math.round(sec % 60)} 秒`);

export function TwinView() {
  const [city, setCity] = useState<CityData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const labels = useRef<HTMLDivElement>(null);

  // Map data loads asynchronously after the page shell (SPA: no blocking, no reload).
  useEffect(() => {
    const controller = new AbortController();
    loadCity(controller.signal)
      .then(setCity)
      .catch((e) => !controller.signal.aborted && setError(String(e)));
    return () => controller.abort();
  }, []);

  const lines = useMemo(() => (city ? prepareLines(city.lines) : null), [city]);
  const { feed, trainsAt } = useTransit(lines);
  const now = useNow();
  const trains = trainsAt(now);

  const toggleLine = (id: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <Stage label="台北車站周邊 3D 模型">
        {city && lines ? (
          <TwinScene
            city={city}
            lines={lines}
            hidden={hidden}
            trainsAt={trainsAt}
            selected={selected}
            onSelect={setSelected}
            labels={labels}
          />
        ) : (
          <SceneLoading text={error ? "地圖資料載入失敗" : "正在載入台北車站周邊的地圖資料"} />
        )}
        <div ref={labels} className={styles.labelLayer} />
      </Stage>

      <ViewIntro title="台北車站周邊" hint="拖曳旋轉、右鍵平移、滾輪縮放；點列車或車站看資訊">
        OpenStreetMap 建築與捷運、臺鐵、高鐵路線的精簡模型，列車即時移動。
      </ViewIntro>

      <GlassPanel as="aside" level={2} className={styles.panel}>
        <FeedStatus feed={feed} />
        {selected?.kind === "train" && lines ? (
          <TrainDetail train={trains.find((t) => t.id === selected.id)} lines={lines} onClose={() => setSelected(null)} />
        ) : selected?.kind === "station" && lines ? (
          <StationDetail name={selected.name} lines={lines} now={now} live={feed?.mode === "live"} onClose={() => setSelected(null)} />
        ) : (
          <Legend lines={lines ?? []} trains={trains} hidden={hidden} onToggle={toggleLine} />
        )}
        <p className={styles.note}>
          地圖：
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>
          （ODbL），約六成建築沒有高度資料，依類型估算。
          {feed?.mode === "live"
            ? "列車：TDX 運輸資料流通服務，位置由車站狀態推算；高鐵與機捷為模擬。"
            : "列車：依班距模擬，不是即時位置。"}
        </p>
      </GlassPanel>
    </>
  );
}

function FeedStatus({ feed }: { feed: ReturnType<typeof useTransit>["feed"] }) {
  if (feed?.mode === "live") {
    const time = new Date(feed.updatedAt).toLocaleTimeString("zh-TW", { hour12: false });
    return (
      <p className={styles.status} data-live>
        <span className={styles.statusDot} aria-hidden />
        即時資料 · {time} 更新
      </p>
    );
  }
  return (
    <p className={styles.status}>
      <span className={styles.statusDot} aria-hidden />
      {feed?.mode === "simulated" && feed.reason === "error" ? "即時資料暫停，改用模擬" : "模擬資料（尚未設定 TDX 金鑰）"}
    </p>
  );
}

function Legend({
  lines,
  trains,
  hidden,
  onToggle,
}: {
  lines: readonly Line[];
  trains: readonly TrainState[];
  hidden: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <>
      <h2>路線</h2>
      <ul className={styles.legend}>
        {lines.map((l) => (
          <li key={l.id}>
            <button type="button" aria-pressed={!hidden.has(l.id)} onClick={() => onToggle(l.id)} className={styles.legendItem}>
              <span className={styles.swatch} style={{ background: l.color }} aria-hidden />
              <span>{l.name}</span>
              <span className={styles.count}>{trains.filter((t) => t.lineId === l.id).length} 列</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function TrainDetail({ train, lines, onClose }: { train?: TrainState; lines: readonly Line[]; onClose: () => void }) {
  if (!train) {
    return (
      <>
        <h2>列車已離開範圍</h2>
        <button type="button" className={styles.back} onClick={onClose}>
          回到路線列表
        </button>
      </>
    );
  }
  const line = lines.find((l) => l.id === train.lineId)!;
  return (
    <>
      <h2 className={styles.titleWithSwatch}>
        <span className={styles.swatch} style={{ background: line.color }} aria-hidden />
        {line.name} {train.towards}
      </h2>
      <dl>
        {train.trainNo && (
          <div>
            <dt>車次</dt>
            <dd>{train.trainNo}</dd>
          </div>
        )}
        <div>
          <dt>狀態</dt>
          <dd>{train.atStation ? `停靠 ${train.atStation}` : train.nextStation ? `前往 ${train.nextStation}` : "行駛中"}</dd>
        </div>
        {train.delayMin !== null && (
          <div>
            <dt>誤點</dt>
            <dd>{train.delayMin > 0 ? `${train.delayMin} 分` : "準點"}</dd>
          </div>
        )}
        <div>
          <dt>資料</dt>
          <dd>{train.source === "live" ? "即時（推算位置）" : "模擬"}</dd>
        </div>
      </dl>
      <button type="button" className={styles.back} onClick={onClose}>
        回到路線列表
      </button>
    </>
  );
}

/** The line's own name for a labelled station (OSM spells 台北 / 臺北 differently per line). */
function stopFor(line: Line, label: string): string | null {
  const airport = label.endsWith("（機捷）");
  if (airport !== (line.id === "A")) return null;
  const want = label.replace("（機捷）", "");
  const canon = (n: string) => {
    const t = n.replace(/臺/g, "台");
    return t === "台北" ? "台北車站" : t;
  };
  return line.stations.find((s) => canon(s.name) === want)?.name ?? null;
}

function StationDetail({
  name,
  lines,
  now,
  live,
  onClose,
}: {
  name: string;
  lines: readonly Line[];
  now: number;
  live: boolean;
  onClose: () => void;
}) {
  const serving = lines.flatMap((line) => {
    const stop = stopFor(line, name);
    return stop ? [{ line, stop }] : [];
  });
  return (
    <>
      <h2>{name}</h2>
      {serving.length === 0 && <p className={styles.empty}>這個車站的路線不在模型範圍內。</p>}
      <ul className={styles.arrivals}>
        {serving.map(({ line: l, stop }) => {
          const sims = nextArrivals(l, stop, now, 1);
          return sims.map((a) => (
            <li key={`${l.id}${a.towards}`}>
              <span className={styles.swatch} style={{ background: l.color }} aria-hidden />
              <span>
                {l.name} {a.towards}
              </span>
              <span className={styles.count}>{a.waits.length ? mmss(a.waits[0]) : "—"}</span>
            </li>
          ));
        })}
      </ul>
      {serving.length > 0 && (
        <p className={styles.empty}>{live ? "到站時間依班距估算，地圖上的列車為即時推算位置。" : "到站時間依班距模擬。"}</p>
      )}
      <button type="button" className={styles.back} onClick={onClose}>
        回到路線列表
      </button>
    </>
  );
}
