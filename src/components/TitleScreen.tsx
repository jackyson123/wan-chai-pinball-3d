"use client";

import { SoundOffIcon, SoundOnIcon } from "@/components/icons";

interface TitleScreenProps {
  best: number;
  muted: boolean;
  onStart: () => void;
  onMute: () => void;
}

export function TitleScreen({ best, muted, onStart, onMute }: TitleScreenProps) {
  return (
    <div className="screen" data-testid="title-screen">
      <div className="title-frame">
        <div className="title-cn">灣仔</div>
        <div className="title-en">WAN CHAI</div>
        <div className="title-en" style={{ fontSize: "clamp(10px,1.5vw,17px)", letterSpacing: "0.34em", color: "#ffb8ec" }}>
          NEON PINBALL 3D
        </div>
        <div className="title-sub" style={{ marginTop: 10 }}>
          霓虹彈珠台 · 三球定生死
        </div>
      </div>

      <p style={{ maxWidth: 460, fontSize: 13, lineHeight: 1.6, color: "rgba(206,232,244,0.82)", margin: 0 }}>
        雨夜灣仔，鋼珠穿過中銀鋼軌、天星小輪、九巴後巷。集齊 5 塊霓虹招牌升到 <span className="neon-amber">5x</span>，
        鎖滿 3 條鋼軌爆發 <span className="neon-cyan">三球齊發</span>。
      </p>

      <button className="play-btn" type="button" onClick={onStart} data-testid="start-button">
        入錢開波 · START
      </button>

      <div className="control-grid">
        <div>
          <kbd>←</kbd>
          <kbd>Z</kbd>
          <kbd>A</kbd> 左擋板
        </div>
        <div>
          <kbd>→</kbd>
          <kbd>D</kbd>
          <kbd>/</kbd> 右擋板
        </div>
        <div>
          <kbd>SPACE</kbd> 拉住發射
        </div>
        <div>
          <kbd>↑</kbd> 拍機（3 次 TILT）
        </div>
        <div>
          <kbd>P</kbd> 暫停
        </div>
        <div>
          <kbd>M</kbd> 靜音
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <span className="best-line">BEST {best.toLocaleString("en-HK")}</span>
        <button className="icon-btn" type="button" onClick={onMute} aria-label={muted ? "開啟音效" : "靜音"}>
          {muted ? <SoundOffIcon /> : <SoundOnIcon />}
        </button>
      </div>
      <div className="best-line" style={{ opacity: 0.55 }}>
        手機可直向遊玩 · 左右屏幕就是擋板
      </div>
    </div>
  );
}
