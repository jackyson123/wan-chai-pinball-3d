"use client";

import type { HudState } from "@/lib/game/engine";
import { SevenSegment } from "@/components/SevenSegment";
import { BusIcon, FerryIcon, NeonIcon, PauseIcon, SoundOffIcon, SoundOnIcon, TowerIcon } from "@/components/icons";

interface HudProps {
  state: HudState;
  best: number;
  onPause: () => void;
  onMute: () => void;
}

function Lamp({ on }: { on: boolean }) {
  return <span className={`lamp${on ? " on" : ""}`} />;
}

export function Hud({ state, best, onPause, onMute }: HudProps) {
  const locks = Math.min(3, state.locks);
  const ferryProgress = Math.min(5, state.ferryHits);
  const neonCount = state.neon.filter(Boolean).length;
  const busSeconds = Math.max(0, Math.ceil(state.busIn));

  return (
    <div className="hud" data-testid="hud">
      <div className="hud-top">
        <div className="hud-left">
          <div className="panel score-panel">
            <div className="label">SCORE 得分</div>
            <SevenSegment value={state.score} digits={8} label="score" />
            <div className="score-meta">
              <span>
                BALL {state.ball}/{3}
              </span>
              <span>{state.multiball ? "MULTIBALL" : `剩 ${state.ballsRemaining} 球`}</span>
            </div>
          </div>

          <div className="panel combo-box">
            <span className="label">COMBO</span>
            <span className={`combo-x${state.combo > 1 ? " neon-amber" : ""}`}>x{Math.max(1, state.combo)}</span>
            <span className="mission-sub" style={{ marginLeft: "auto" }}>
              {state.multiplier > 1 ? `霓虹 ${state.multiplier}x` : "打招牌升倍"}
            </span>
          </div>

          <div className="panel mission-list">
            <div className={`mission${locks >= 3 ? " done" : ""}`}>
              <span className="mission-icon">
                <TowerIcon />
              </span>
              <span>
                中銀鋼軌
                <span className="mission-sub" style={{ display: "block" }}>
                  BANK OF CHINA LOCK
                </span>
              </span>
              <span className="lamp-row">
                {[0, 1, 2].map((i) => (
                  <Lamp key={i} on={i < locks} />
                ))}
              </span>
            </div>

            <div className={`mission${ferryProgress >= 5 ? " done" : ""}`}>
              <span className="mission-icon">
                <FerryIcon />
              </span>
              <span>
                天星小輪
                <span className="mission-sub" style={{ display: "block" }}>
                  {state.jackpot.toLocaleString("en-HK")} JACKPOT
                </span>
              </span>
              <span className="lamp-row">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Lamp key={i} on={i < ferryProgress} />
                ))}
              </span>
            </div>

            <div className={`mission${state.busOpen ? " done" : ""}`}>
              <span className="mission-icon">
                <BusIcon />
              </span>
              <span>
                雙層九巴
                <span className="mission-sub" style={{ display: "block" }}>
                  {state.busOpen ? "後巷 OPEN" : `NEXT ${busSeconds}s`}
                </span>
              </span>
              <span className="lamp-row">
                <Lamp on={state.busOpen} />
              </span>
            </div>

            <div className={`mission${neonCount >= 5 ? " done" : ""}`}>
              <span className="mission-icon">
                <NeonIcon />
              </span>
              <span>
                霓虹招牌
                <span className="mission-sub" style={{ display: "block" }}>
                  NEON SIGNS {neonCount}/5
                </span>
              </span>
              <span className="lamp-row">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Lamp key={i} on={state.neon[i] ?? false} />
                ))}
              </span>
            </div>
          </div>

          <div className="hud-mobile-missions">
            <span className={`chip${locks >= 3 ? " on" : ""}`}>中銀 {locks}/3</span>
            <span className={`chip${ferryProgress >= 5 ? " on" : ""}`}>天星 {ferryProgress}/5</span>
            <span className={`chip${state.busOpen ? " on" : ""}`}>九巴 {state.busOpen ? "OPEN" : `${busSeconds}s`}</span>
            <span className={`chip${neonCount >= 5 ? " on" : ""}`}>霓虹 {neonCount}/5</span>
          </div>
        </div>

        <div className="hud-right">
          <div className="top-actions">
            <button className="icon-btn" type="button" onClick={onMute} aria-label={state.muted ? "開啟音效" : "靜音"}>
              {state.muted ? <SoundOffIcon /> : <SoundOnIcon />}
            </button>
            <button className="icon-btn" type="button" onClick={onPause} aria-label="暫停">
              <PauseIcon />
            </button>
          </div>

          <div className="panel stat">
            <span className="label">HIGH</span>
            <span className="value-num neon-amber">{Math.max(best, state.highScore).toLocaleString("en-HK")}</span>
          </div>

          <div className="panel panel--pink stat">
            <span className="label">JACKPOT</span>
            <span className="value-num neon-pink">{state.jackpot.toLocaleString("en-HK")}</span>
          </div>

          <div className="panel stat">
            <span className="label">MULTI</span>
            <span className="mult-bar">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={`mult-cell${state.multiplier >= n ? " on" : ""}`} />
              ))}
            </span>
          </div>

          <div className="panel stat">
            <span className="label">TILT</span>
            <span className="value-num" style={{ color: state.tilt > 0 ? "#ff5a72" : "rgba(200,235,246,0.55)" }}>
              {state.tilt > 0 ? `${state.tilt.toFixed(1)}s` : "OK"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
