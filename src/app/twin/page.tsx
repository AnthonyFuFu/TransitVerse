import TransitTwinScene from "@/components/twin/TransitTwinScene";

export default function TwinPage() {
  return (
    <section className="twin-page">
      <p className="eyebrow">01 / DIGITAL TWIN</p>

      <h1>CyberTwin</h1>

      <p className="twin-description">
        這是一個虛構捷運系統的靜態 3D 示意場景。點選車站，查看對應資訊。
      </p>

      <TransitTwinScene />
    </section>
  );
}
