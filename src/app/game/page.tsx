import CollectGame from "@/components/game/CollectGame";

export default function GamePage() {
  return (
    <section className="game-page">
      <p className="eyebrow">02 / INTERACTIVE GAME</p>
      <h1>晶體收集</h1>
      <p className="game-description">
        操作方塊在場地中移動，收集全部 5 個晶體。
      </p>

      <CollectGame />
    </section>
  );
}
