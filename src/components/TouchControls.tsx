"use client";

import { useCallback, useRef, useState } from "react";
import { FlipperIcon, LaunchIcon, NudgeIcon } from "@/components/icons";

interface TouchControlsProps {
  onFlipper: (side: "left" | "right", pressed: boolean) => void;
  onPlunger: (held: boolean) => void;
  onNudge: () => void;
  charge: number;
  disabled?: boolean;
}

export function TouchControls({ onFlipper, onPlunger, onNudge, charge, disabled }: TouchControlsProps) {
  const [left, setLeft] = useState(false);
  const [right, setRight] = useState(false);
  const [launch, setLaunch] = useState(false);
  const held = useRef<{ left: number | null; right: number | null; plunge: number | null }>({ left: null, right: null, plunge: null });

  const press = useCallback(
    (side: "left" | "right", pressed: boolean) => {
      if (disabled) return;
      if (side === "left") setLeft(pressed);
      else setRight(pressed);
      onFlipper(side, pressed);
    },
    [disabled, onFlipper],
  );

  const padHandlers = (side: "left" | "right") => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      held.current[side] = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic pointer events have no capture target */
      }
      press(side, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (held.current[side] === e.pointerId) held.current[side] = null;
      press(side, false);
    },
    onPointerCancel: () => press(side, false),
    onPointerLeave: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.buttons === 0 && held.current[side] === null) press(side, false);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const releasePlunger = () => {
    setLaunch(false);
    held.current.plunge = null;
    onPlunger(false);
  };

  return (
    <div className="touch-layer" aria-hidden={disabled}>
      <div className={`pad${left ? " pressed" : ""}`} {...padHandlers("left")} data-testid="flipper-left">
        <FlipperIcon side="left" />
        <span>左 FLIPPER</span>
        <span style={{ fontSize: 9, opacity: 0.55 }}>← / Z / A</span>
      </div>

      <div className="launch-box">
        <button className="nudge-btn" type="button" onClick={onNudge} data-testid="nudge">
          <NudgeIcon width={12} height={12} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
          拍機 NUDGE
        </button>
        <button
          type="button"
          className={`launch-btn${launch ? " pressed" : ""}`}
          style={{ ["--charge" as string]: `${Math.round(charge * 100)}%` }}
          data-testid="plunger"
          onPointerDown={(e) => {
            e.preventDefault();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* synthetic pointer events have no capture target */
            }
            held.current.plunge = e.pointerId;
            setLaunch(true);
            onPlunger(true);
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            releasePlunger();
          }}
          onPointerCancel={releasePlunger}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="拉弓發射"
        >
          <span className="launch-charge" />
          <span style={{ display: "grid", placeItems: "center", gap: 2 }}>
            <LaunchIcon width={18} height={18} />
            <span>發射</span>
          </span>
        </button>
      </div>

      <div className={`pad${right ? " pressed" : ""}`} {...padHandlers("right")} data-testid="flipper-right">
        <FlipperIcon side="right" />
        <span>右 FLIPPER</span>
        <span style={{ fontSize: 9, opacity: 0.55 }}>→ / D / /</span>
      </div>
    </div>
  );
}
