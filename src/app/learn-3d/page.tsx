import BasicScene from "@/components/three/BasicScene";

export default function Learn3DPage() {
  return (
    <section className="learn-page">
      <p className="eyebrow">THREE.JS / REACT THREE FIBER</p>

      <h1>基礎 3D 場景</h1>

      <p className="learn-description">
        把滑鼠移到方塊上讓它變色，點擊方塊切換大小，拖曳場景旋轉視角。
      </p>

      <BasicScene />

      <p className="scene-tip">
        操作提示：拖曳旋轉視角 · 滾輪縮放 · 點擊方塊切換大小
      </p>
    </section>
  );
}