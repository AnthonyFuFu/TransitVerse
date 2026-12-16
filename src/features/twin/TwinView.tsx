"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { GlassPanel } from "@/shared/ui/Glass";
import { SceneLoading, Stage, ViewIntro } from "@/shared/ui/Stage";
import type { StreamStats } from "./city/tileStreamer";
import { loadCity, type CityIndex } from "./city/types";
import { lineGroups, prepareLines, type Line, type LineGroup } from "./transit/lines";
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
  const [city, setCity] = useState<CityIndex | null>(null);
  const [stats, setStats] = useState<StreamStats | null>(null);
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

  // Labels are HTML buttons over the canvas: hand the canvas whatever they
  // don't use themselves (wheel zoom, middle-drag pan, right-drag orbit).
  useEffect(() => {
    const layer = labels.current;
    if (!layer) return;
    const canvas = () => layer.parentElement?.querySelector("canvas") ?? null;
    const onWheel = (e: WheelEvent) => {
      const target = canvas();
      if (!target) return;
      e.preventDefault();
      target.dispatchEvent(new WheelEvent("wheel", e));
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 0) return; // left: the label's own click
      const target = canvas();
      if (!target) return;
      e.preventDefault(); // no middle-click autoscroll
      target.dispatchEvent(new PointerEvent("pointerdown", e));
    };
    const onContextMenu = (e: Event) => e.preventDefault();
    layer.addEventListener("wheel", onWheel, { passive: false });
    layer.addEventListener("pointerdown", onPointerDown);
    layer.addEventListener("contextmenu", onContextMenu);
    return () => {
      layer.removeEventListener("wheel", onWheel);
      layer.removeEventListener("pointerdown", onPointerDown);
      layer.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);

  const lines = useMemo(() => (city ? prepareLines(city.lines) : null), [city]);
  const groups = useMemo(() => (lines ? lineGroups(lines) : []), [lines]);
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
      <Stage label="臺北市 3D 地圖">
        {city && lines ? (
          <TwinScene
            index={city}
            lines={lines}
            hidden={hidden}
            trainsAt={trainsAt}
            selected={selected}
            onSelect={setSelected}
            onStats={setStats}
            labels={labels}
          />
        ) : (
          <SceneLoading text={error ? "地圖資料載入失敗" : "正在載入臺北市的地圖資料"} />
        )}
        <div ref={labels} className={styles.labelLayer} />
      </Stage>

      <ViewIntro title="臺北市" hint="左鍵選取・中鍵拖曳平移・右鍵拖曳旋轉・滾輪縮放">
        12 個行政區與整個軌道路網。建築只載入鏡頭附近的區塊，離開後就釋放。
      </ViewIntro>

      <GlassPanel as="aside" level={2} className={styles.panel}>
        <FeedStatus feed={feed} />
        {selected?.kind === "train" && lines ? (
          <TrainDetail train={trains.find((t) => t.id === selected.id)} lines={lines} onClose={() => setSelected(null)} />
        ) : selected?.kind === "station" && lines && city ? (
          <StationDetail
            name={selected.name}
            district={city.stations.find((s) => s.name === selected.name)?.district ?? null}
            lines={lines}
            now={now}
            live={feed?.mode === "live"}
            onSelect={setSelected}
            onClose={() => setSelected(null)}
          />
        ) : selected?.kind === "district" && city ? (
          <DistrictDetail index={city} name={selected.name} onSelect={setSelected} onClose={() => setSelected(null)} />
        ) : (
          <Legend groups={groups} lines={lines ?? []} trains={trains} hidden={hidden} onToggle={toggleLine} />
        )}
        <BuildingStatus stats={stats} />
        <p className={styles.note}>
          地圖：
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>
          （ODbL），多數建築沒有高度資料，依類型估算。
          {feed?.mode === "live"
            ? "列車：TDX 運輸資料流通服務，北捷與臺鐵位置由車站狀態推算；其他路線為模擬。"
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

function BuildingStatus({ stats }: { stats: StreamStats | null }) {
  if (!stats) return null;
  return (
    <p className={styles.streamStatus}>
      {stats.tiles === 0 && stats.loading === 0
        ? "建築：鏡頭太遠，未載入（拉近就會出現）"
        : `建築：${stats.tiles} 個區塊・${stats.buildings.toLocaleString("zh-TW")} 棟${stats.loading ? `，載入中 ${stats.loading}` : ""}`}
    </p>
  );
}

function Legend({
  groups,
  lines,
  trains,
  hidden,
  onToggle,
}: {
  groups: readonly LineGroup[];
  lines: readonly Line[];
  trains: readonly TrainState[];
  hidden: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  const groupOf = new Map(lines.map((l) => [l.id, l.group]));
  return (
    <>
      <h2>路線</h2>
      <ul className={styles.legend}>
        {groups.map((g) => (
          <li key={g.id}>
            <button type="button" aria-pressed={!hidden.has(g.id)} onClick={() => onToggle(g.id)} className={styles.legendItem}>
              <span className={styles.swatch} style={{ background: g.color }} aria-hidden />
              <span>{g.name}</span>
              <span className={styles.count}>{trains.filter((t) => groupOf.get(t.lineId) === g.id).length} 列</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function DistrictDetail({
  index,
  name,
  onSelect,
  onClose,
}: {
  index: CityIndex;
  name: string;
  onSelect: (s: Selection) => void;
  onClose: () => void;
}) {
  const d = index.districts.find((x) => x.name === name);
  if (!d) return null;
  const stations = index.stations.filter((s) => s.district === name);
  return (
    <>
      <h2>
        {d.name} <span className={styles.subtitle}>{d.en}</span>
      </h2>
      <dl>
        <div>
          <dt>面積</dt>
          <dd>{d.areaKm2} km²</dd>
        </div>
        <div>
          <dt>建築（OSM）</dt>
          <dd>{d.buildings.toLocaleString("zh-TW")} 棟</dd>
        </div>
        <div>
          <dt>軌道車站</dt>
          <dd>{stations.length} 站</dd>
        </div>
      </dl>
      {stations.length > 0 && (
        <ul className={styles.chips}>
          {stations.map((s) => (
            <li key={s.name}>
              <button type="button" onClick={() => onSelect({ kind: "station", name: s.name })}>
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={styles.back} onClick={onClose}>
        回到路線列表
      </button>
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
  if (airport !== (line.group === "A")) return null;
  const want = label.replace("（機捷）", "");
  const canon = (n: string) => {
    const t = n.replace(/臺/g, "台");
    return t === "台北" ? "台北車站" : t;
  };
  return line.stations.find((s) => canon(s.name) === want)?.name ?? null;
}

function StationDetail({
  name,
  district,
  lines,
  now,
  live,
  onSelect,
  onClose,
}: {
  name: string;
  district: string | null;
  lines: readonly Line[];
  now: number;
  live: boolean;
  onSelect: (s: Selection) => void;
  onClose: () => void;
}) {
  // One row per line and direction; on shared trunks (e.g. 中和新蘆線) the soonest branch train wins.
  const rows = new Map<string, { name: string; color: string; towards: string; wait: number }>();
  for (const line of lines) {
    const stop = stopFor(line, name);
    if (!stop) continue;
    for (const a of nextArrivals(line, stop, now, 1)) {
      if (!a.waits.length || a.towards === `往${stop}`) continue; // trains terminating here
      const groupName = line.name.replace(/（.*）$/, "");
      const key = `${line.group}${a.towards}`;
      const prev = rows.get(key);
      if (!prev || a.waits[0] < prev.wait) rows.set(key, { name: groupName, color: line.color, towards: a.towards, wait: a.waits[0] });
    }
  }
  const list = [...rows.entries()];
  return (
    <>
      <h2>{name}</h2>
      {district && (
        <button type="button" className={styles.crumb} onClick={() => onSelect({ kind: "district", name: district })}>
          {district}
        </button>
      )}
      {list.length === 0 && <p className={styles.empty}>這個車站的路線不在模型範圍內。</p>}
      <ul className={styles.arrivals}>
        {list.map(([key, r]) => (
          <li key={key}>
            <span className={styles.swatch} style={{ background: r.color }} aria-hidden />
            <span>
              {r.name} {r.towards}
            </span>
            <span className={styles.count}>{mmss(r.wait)}</span>
          </li>
        ))}
      </ul>
      {list.length > 0 && (
        <p className={styles.empty}>{live ? "到站時間依班距估算，地圖上的列車為即時推算位置。" : "到站時間依班距模擬。"}</p>
      )}
      <button type="button" className={styles.back} onClick={onClose}>
        回到路線列表
      </button>
    </>
  );
}
