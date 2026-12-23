import { useId } from "react";

type Props = {
  size?: number;
  tone?: "blue" | "white";
  bolt?: boolean;
  className?: string;
};

export function LogoMark({
  size = 96,
  tone = "blue",
  bolt = true,
  className,
}: Props) {
  const uid = useId().replace(/:/g, "");
  const main = tone === "blue" ? "#1f3bff" : "#ffffff";
  const glow = tone === "blue" ? "#6f84ff" : "#d6dcff";

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="OTech"
    >
      <defs>
        <filter id={`arc-${uid}`} x="-40%" y="-40%" width="180%" height="180%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035"
            numOctaves="2"
            seed="1"
            result="n"
          >
            <animate
              attributeName="seed"
              dur="0.9s"
              values="1;2;3;4;5;6;7"
              calcMode="discrete"
              repeatCount="indefinite"
            />
          </feTurbulence>
          <feDisplacementMap
            in="SourceGraphic"
            in2="n"
            scale="6"
            xChannelSelector="R"
            yChannelSelector="G"
          />
          <feGaussianBlur stdDeviation="0.5" />
        </filter>
        <filter id={`glow-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <circle
        cx="60"
        cy="60"
        r="44"
        fill="none"
        stroke={main}
        strokeWidth="11"
        filter={`url(#glow-${uid})`}
      />

      {bolt && (
        <g
          filter={`url(#arc-${uid})`}
          fill="none"
          stroke={glow}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle
            cx="60"
            cy="60"
            r="50"
            strokeWidth="1.3"
            strokeDasharray="16 10 4 26 9 14"
          >
            <animate
              attributeName="stroke-dashoffset"
              from="0"
              to="-79"
              dur="2.2s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              values="1;0.35;1;0.7;1"
              dur="1.3s"
              repeatCount="indefinite"
            />
          </circle>
          <circle
            cx="60"
            cy="60"
            r="38"
            strokeWidth="1"
            strokeDasharray="6 18 3 30"
            opacity="0.7"
          >
            <animate
              attributeName="stroke-dashoffset"
              from="0"
              to="57"
              dur="1.7s"
              repeatCount="indefinite"
            />
          </circle>
          <path d="M92 18 L82 38 L90 38 L78 62" strokeWidth="2.2">
            <animate
              attributeName="opacity"
              values="0;1;0;0;1;0"
              keyTimes="0;0.06;0.12;0.6;0.66;1"
              dur="3.2s"
              repeatCount="indefinite"
            />
          </path>
        </g>
      )}

      <text
        x="60"
        y="68.5"
        textAnchor="middle"
        fontFamily="'Sora Variable', Sora, Inter, sans-serif"
        fontWeight="800"
        fontSize="25"
        letterSpacing="-0.6"
        fill={main}
      >
        Tech
      </text>
    </svg>
  );
}

export function LogoSmall({
  size = 28,
  tone = "blue",
  className,
}: {
  size?: number;
  tone?: "blue" | "white";
  className?: string;
}) {
  const main = tone === "blue" ? "#1f3bff" : "#ffffff";
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="OTech"
    >
      <circle
        cx="60"
        cy="60"
        r="44"
        fill="none"
        stroke={main}
        strokeWidth="13"
      />
      <text
        x="60"
        y="68.5"
        textAnchor="middle"
        fontFamily="'Sora Variable', Sora, Inter, sans-serif"
        fontWeight="800"
        fontSize="25"
        letterSpacing="-0.6"
        fill={main}
      >
        Tech
      </text>
    </svg>
  );
}
