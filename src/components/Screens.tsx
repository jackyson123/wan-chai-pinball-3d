"use client";

import { SevenSegment } from "@/components/SevenSegment";

export function PauseOverlay({ onResume, onRestart }: { onResume: () => void; onRestart: () => void }) {
  return (
    <div className="screen" data-testid="pause-screen" style={{ background: "rgba(2,6,11,0.78)" }}>
      <div className="title-en">PAUSED</div>
      <div className="title-sub">霓虹仲亮住等你</div>
      <button className="play-btn" type="button" onClick={onResume} data-testid="resume-button">
        繼續 · RESUME
      </button>
      <button className="play-btn secondary" type="button" onClick={onRestart}>
        重新開局
      </button>
    </div>
  );
}

export function GameOverScreen({
  score,
  best,
  newRecord,
  onRestart,
}: {
  score: number;
  best: number;
  newRecord: boolean;
  onRestart: () => void;
}) {
  return (
    <div className="screen" data-testid="gameover-screen">
      <div className="title-sub">GAME OVER · 三球用完</div>
      <div className="over-score">
        <SevenSegment value={score} digits={8} label="final score" />
      </div>
      {newRecord ? <div className="badge">NEW RECORD 新紀錄</div> : <div className="best-line">BEST {best.toLocaleString("en-HK")}</div>}
      <button className="play-btn secondary" type="button" onClick={onRestart} data-testid="restart-button">
        再嚟一局 · PLAY AGAIN
      </button>
      <p style={{ maxWidth: 380, fontSize: 12, lineHeight: 1.6, color: "rgba(180,214,230,0.7)", margin: 0 }}>
        貼士：先打齊 5 塊霓虹招牌拉高倍數，再用中銀鋼軌儲 Multiball，最後用三球一齊掃天星小輪 Jackpot。
      </p>
    </div>
  );
}
