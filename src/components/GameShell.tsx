"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Hud } from "@/components/Hud";
import { TouchControls } from "@/components/TouchControls";
import { TitleScreen } from "@/components/TitleScreen";
import { GameOverScreen, PauseOverlay } from "@/components/Screens";
import { PinballEngine, type HudState, type UiEvent } from "@/lib/game/engine";
import { readHighScore } from "@/lib/game/storage";

type Toast = { id: number; text: string; sub?: string; color?: string };

export function GameShell() {
  const holder = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PinballEngine | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [best, setBest] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [flash, setFlash] = useState<{ id: number; color: string; strength: number } | null>(null);
  const [result, setResult] = useState<{ score: number; high: number; newRecord: boolean } | null>(null);
  const [muted, setMuted] = useState(false);
  const toastId = useRef(0);
  const flashId = useRef(0);
  const holdTimer = useRef<number | null>(null);

  const pushToast = useCallback((toast: Omit<Toast, "id">) => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((prev) => [...prev.slice(-2), { id, ...toast }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 1650);
  }, []);

  const onEvent = useCallback(
    (event: UiEvent) => {
      if (event.kind === "toast") pushToast({ text: event.text, sub: event.sub, color: event.color });
      else if (event.kind === "flash") {
        flashId.current += 1;
        const id = flashId.current;
        setFlash({ id, color: event.color, strength: event.strength ?? 0.2 });
        window.setTimeout(() => setFlash((f) => (f && f.id === id ? null : f)), 140);
      } else if (event.kind === "gameover") {
        setResult({ score: event.score, high: event.high, newRecord: event.newRecord });
        setBest(event.high);
      }
    },
    [pushToast],
  );

  useEffect(() => {
    setBest(readHighScore());
    const container = holder.current;
    if (!container) return;
    const canvas = document.createElement("canvas");
    canvas.className = "game-canvas";
    canvas.setAttribute("aria-label", "灣仔霓虹彈珠台 3D 遊戲畫面");
    container.appendChild(canvas);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const engine = new PinballEngine(canvas, {
      onHud: (state) => {
        setHud(state);
        setMuted(state.muted);
        if (state.highScore > 0) setBest((b) => Math.max(b, state.highScore));
      },
      onEvent,
      reducedMotion: reduced,
    });
    engineRef.current = engine;

    const onResize = () => engine.setReducedMotion(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      if (holdTimer.current) window.clearTimeout(holdTimer.current);
      engine.dispose();
      engineRef.current = null;
      canvas.remove();
    };
  }, [onEvent]);

  const start = useCallback(() => {
    setResult(null);
    setToasts([]);
    engineRef.current?.start();
  }, []);

  const toggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setMuted((m) => {
      engine.setMuted(!m);
      return !m;
    });
  }, []);

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const key = e.key;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "/", "Escape"].includes(key)) e.preventDefault();
      if (key === "ArrowLeft" || key === "z" || key === "Z" || key === "a" || key === "A") {
        if (!e.repeat) engine.setFlipper("left", true);
      } else if (key === "ArrowRight" || key === "/" || key === "d" || key === "D") {
        if (!e.repeat) engine.setFlipper("right", true);
      } else if (key === " ") {
        if (!e.repeat) engine.setPlunger(true);
      } else if (key === "ArrowUp") {
        if (!e.repeat) engine.nudge(1);
      } else if (key === "p" || key === "P" || key === "Escape") {
        if (!e.repeat) engine.togglePause();
      } else if (key === "m" || key === "M") {
        if (!e.repeat) toggleMute();
      }
    };
    const keyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const key = e.key;
      if (key === "ArrowLeft" || key === "z" || key === "Z" || key === "a" || key === "A") engine.setFlipper("left", false);
      else if (key === "ArrowRight" || key === "/" || key === "d" || key === "D") engine.setFlipper("right", false);
      else if (key === " ") engine.setPlunger(false);
    };
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
    };
  }, [toggleMute]);

  const phase = hud?.phase ?? "title";
  const pause = useCallback(() => engineRef.current?.pause(), []);
  const resume = useCallback(() => engineRef.current?.resume(), []);

  return (
    <main className="game-root" ref={holder}>
      <div className="screen-fx" />
      {flash ? (
        <div
          className="flash-layer"
          style={{
            background: `radial-gradient(circle at 50% 45%, ${flash.color} 0%, transparent 68%)`,
            opacity: flash.strength,
            transition: "opacity 120ms ease-out",
          }}
        />
      ) : null}

      {phase !== "title" && hud ? <Hud state={hud} best={best} onPause={pause} onMute={toggleMute} /> : null}

      {phase !== "title" && hud ? (
        <div className="brand">
          <div className="brand-cn">灣仔霓虹彈珠台</div>
          <div className="brand-en">WAN CHAI NEON PINBALL 3D</div>
        </div>
      ) : null}

      {(phase === "playing" || phase === "paused") && hud ? (
        <TouchControls
          onFlipper={(side, pressed) => engineRef.current?.setFlipper(side, pressed)}
          onPlunger={(held) => engineRef.current?.setPlunger(held)}
          onNudge={() => engineRef.current?.nudge(1)}
          charge={hud.plunge}
          disabled={phase === "paused"}
        />
      ) : null}

      {phase === "playing" ? (
        <div className="hint-bar">
          <span>
            <kbd>←</kbd>
            <kbd>→</kbd> FLIP
          </span>
          <span>
            <kbd>SPACE</kbd> LAUNCH
          </span>
          <span>
            <kbd>↑</kbd> NUDGE
          </span>
        </div>
      ) : null}

      <div className="toast-stack">
        {toasts.map((t) => (
          <div className="toast" key={t.id} style={t.color ? { borderColor: t.color, color: t.color } : undefined}>
            {t.text}
            {t.sub ? <small>{t.sub}</small> : null}
          </div>
        ))}
      </div>

      {phase === "title" ? (
        <TitleScreen best={best} muted={muted} onStart={start} onMute={toggleMute} />
      ) : null}

      {phase === "paused" && hud ? (
        <PauseOverlay onResume={resume} onRestart={start} />
      ) : null}

      {phase === "over" && hud ? (
        <GameOverScreen
          score={result?.score ?? hud.score}
          best={Math.max(best, result?.high ?? 0)}
          newRecord={result?.newRecord ?? false}
          onRestart={start}
        />
      ) : null}
    </main>
  );
}
