import { HomeScene } from "@/features/home/HomeScene";
import styles from "@/features/home/home.module.css";
import { GlassLink } from "@/shared/ui/Glass";
import { Stage } from "@/shared/ui/Stage";

export default function HomePage() {
  return (
    <>
      <Stage label="會動的城市模型">
        <HomeScene />
      </Stage>
      <div className={styles.scrim} />

      <section className={styles.hero}>
        <h1 className={styles.title}>把交通世界帶進 3D 空間</h1>
        <p className={styles.lede}>
          在瀏覽器裡畫線、推拉成形，蓋出自己的城市；或看看一條會動的捷運線。這裡是練習
          three.js 的工作室。
        </p>
        <div className={styles.actions}>
          <GlassLink variant="signal" href="/studio">
            開始建模
          </GlassLink>
          <GlassLink href="/twin">看捷運模型</GlassLink>
        </div>
      </section>
    </>
  );
}
