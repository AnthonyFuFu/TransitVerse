import Link from "next/link";

export default function HomePage() {
  return (
    <div className="home-page">
      <section className="hero">
        <p className="eyebrow">A 3D TRANSIT EXPERIMENT</p>

        <h1>
          把交通世界，
          <br />
          帶進 <span>3D 空間。</span>
        </h1>

        <p className="hero-description">
          TransitVerse 是一個探索交通數位分身與 3D 互動體驗的實驗專案。
          從小遊戲開始認識 3D，再嘗試把真實交通系統呈現在虛擬場景中。
        </p>

        <div className="hero-actions">
          <Link className="button button-primary" href="/twin">
            探索 CyberTwin
          </Link>
          <Link className="button button-secondary" href="/game">
            前往小遊戲
          </Link>
        </div>

        <div className="project-label">
          <span className="status-dot" />
          LEARNING PROJECT · IN DEVELOPMENT
        </div>
      </section>

      <section className="project-grid" aria-label="專案內容">
        <Link className="project-card" href="/twin">
          <p className="card-number">01 / DIGITAL TWIN</p>
          <h2>CyberTwin</h2>
          <p>
            探索如何在 3D 場景中呈現車站、路線與交通工具。
          </p>
          <span className="card-link">查看專案 →</span>
        </Link>

        <Link className="project-card" href="/game">
          <p className="card-number">02 / INTERACTIVE GAME</p>
          <h2>小遊戲實驗室</h2>
          <p>
            透過操作與互動，測試 3D 場景可以做到什麼。
          </p>
          <span className="card-link">開始探索 →</span>
        </Link>
      </section>
    </div>
  );
}
