import { cn } from '@/lib/cn';

/**
 * Tiny inline bar "spark bar" chart — no chart library, ~no JS. Renders a
 * series of bars (0..1-anchored heights) as pure SVG; used on overview pages
 * to visualize the last 14 days of call activity.
 */
export function SparkBars({
  points,
  className,
  barClassName,
}: {
  /** Numbers in counts; scaled against the max of the series */
  points: number[];
  className?: string;
  barClassName?: string;
}) {
  if (points.length === 0) return null;
  const max = Math.max(...points, 1);
  const W = 100;
  const H = 32;
  const gap = 2;
  const bw = (W - gap * (points.length - 1)) / points.length;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn('w-full text-primary', className)} preserveAspectRatio="none" aria-hidden>
      {points.map((p, i) => {
        const h = Math.max(p > 0 ? (p / max) * H : 0, p > 0 ? 2 : 1);
        return (
          <rect
            key={i}
            x={i * (bw + gap)}
            y={H - h}
            width={bw}
            height={h}
            rx={1.5}
            className={cn(barClassName, p > 0 ? 'fill-current' : 'fill-current opacity-20')}
          />
        );
      })}
    </svg>
  );
}
