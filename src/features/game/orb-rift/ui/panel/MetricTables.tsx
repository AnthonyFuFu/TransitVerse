"use client";

import { METRIC_KEYS, type MetricKey } from "../../core/maze/dcmg";
import type { MazeDesign } from "../../core/maze/generate";
import { METRIC_LABEL } from "../../core/presets";
import styles from "../orbRift.module.css";

const pct = (v: number) => `${(v * 100).toFixed(0)}%`;

/** Targets against measured values, dead-end tree counts and (for the quadrant preset) region metrics. */
export function MetricTables({ design: D }: { design: MazeDesign }) {
  const { met } = D, c = met.counts;
  const count: Record<MetricKey, number> = { turn: c[2], straight: c[1], tj: c[3], cross: c[4], term: c[0], len: met.L, pturn: met.turns, dec: met.decisions };
  return (
    <>
      <table className={styles.table}>
        <caption>基本指標：目標與實測</caption>
        <thead>
          <tr>
            <th>指標</th>
            <th>目標</th>
            <th>實測</th>
            <th>個數</th>
            <th>差</th>
          </tr>
        </thead>
        <tbody>
          {METRIC_KEYS.map((k) => {
            const t = D.spec.targets[k];
            return (
              <tr key={k}>
                <td>{METRIC_LABEL[k]}</td>
                <td>{t == null ? "—" : pct(t)}</td>
                <td>{pct(met[k])}</td>
                <td>{count[k]}</td>
                <td>{t == null ? "" : Math.abs(met[k] - t).toFixed(2)}</td>
              </tr>
            );
          })}
          <tr>
            <td>死巷樹 前向／後向／凹室</td>
            <td />
            <td colSpan={3}>
              {D.de.forward} / {D.de.backward} / {D.de.alcove}
            </td>
          </tr>
        </tbody>
      </table>
      {D.spec.regions && met.regions ? (
        <table className={styles.table}>
          <caption>分區局部指標</caption>
          <thead>
            <tr>
              <th>區域</th>
              <th>轉彎 目標／實測</th>
              <th>直線 目標／實測</th>
            </tr>
          </thead>
          <tbody>
            {D.spec.regions.map((q, i) => (
              <tr key={q.name}>
                <td>{q.name}</td>
                <td>
                  {pct(q.t.turn)} / {pct(met.regions![i].turn)}
                </td>
                <td>
                  {pct(q.t.straight)} / {pct(met.regions![i].straight)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </>
  );
}
