// src/components/Spinner.jsx
export default function Spinner({
  size = 40,
  color = "#9CA3AF", // grey-400
  duration = 1.2,
}) {
  // 12 spokes with staggered fade -> classic loader
  const bars = Array.from({ length: 12 });
  const cx = 12,
    cy = 12;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="status"
      aria-label="Loading"
    >
      <title>Loading…</title>
      {bars.map((_, i) => (
        <g key={i} transform={`rotate(${i * 30} ${cx} ${cy})`}>
          <rect
            className="spinner-bar"
            x={cx - 1.25}
            y={1.5}
            rx={1.25}
            width={2.5}
            height={5.5}
            fill={color}
            style={{
              animationDelay: `${(-duration + (i * duration) / 12).toFixed(
                3
              )}s`,
              animationDuration: `${duration}s`,
            }}
          />
        </g>
      ))}
    </svg>
  );
}
