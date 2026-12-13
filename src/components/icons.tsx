import type { SVGProps } from "react";

const base = (props: SVGProps<SVGSVGElement>) => ({
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  ...props,
});

export function TowerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M12 2 L12 22" />
      <path d="M7 22 L7 10 L12 5 M17 22 L17 10 L12 5" />
      <path d="M7 14 H17 M7 18 H17" />
    </svg>
  );
}

export function FerryIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 15 H21 L18 20 H6 Z" />
      <path d="M6 15 V10 H18 V15" />
      <path d="M9 10 V7 H15 V10" />
      <path d="M12 7 V3" />
    </svg>
  );
}

export function BusIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="3" width="16" height="15" rx="2.5" />
      <path d="M4 10 H20" />
      <circle cx="8" cy="20" r="1.6" />
      <circle cx="16" cy="20" r="1.6" />
      <path d="M8 6.5 H11 M13 6.5 H16" />
    </svg>
  );
}

export function NeonIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M7 9 H17 M7 13 H13 M7 17 H9" />
    </svg>
  );
}

export function BallIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8" />
      <path d="M8 10 a5 5 0 0 1 6 -2" />
    </svg>
  );
}

export function SoundOnIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M4 9 H7 L12 5 V19 L7 15 H4 Z" />
      <path d="M16 9 a4 4 0 0 1 0 6" />
      <path d="M18.5 6.5 a8 8 0 0 1 0 11" />
    </svg>
  );
}

export function SoundOffIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M4 9 H7 L12 5 V19 L7 15 H4 Z" />
      <path d="M16 9 L21 15 M21 9 L16 15" />
    </svg>
  );
}

export function PauseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="7" y="5" width="3.5" height="14" rx="1" />
      <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
    </svg>
  );
}

export function FlipperIcon({ side = "left", ...props }: SVGProps<SVGSVGElement> & { side?: "left" | "right" }) {
  return (
    <svg {...base(props)} width={26} height={26}>
      <g transform={side === "right" ? "scale(-1,1) translate(-24,0)" : undefined}>
        <path d="M4 18 L10 18 Q19 16 20 11 Q13 9 9 11 Z" />
        <circle cx="8" cy="14" r="1.4" />
      </g>
    </svg>
  );
}

export function NudgeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M4 20 H20" />
      <path d="M8 20 V9 a4 4 0 0 1 8 0 V20" />
      <path d="M6 4 L8 6 M18 4 L16 6" />
    </svg>
  );
}

export function LaunchIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M12 20 V6" />
      <path d="M7 11 L12 5 L17 11" />
      <path d="M5 21 H19" />
    </svg>
  );
}
