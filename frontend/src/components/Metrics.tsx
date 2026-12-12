import { useEffect, useRef } from "react";
import type { LucideIcon } from "lucide-react";

export function Metrics({
  metrics,
  className = "",
}: {
  metrics: ReadonlyArray<readonly [string, string | number, LucideIcon]>;
  className?: string;
}) {
  return (
    <div className={"metrics " + className}>
      {metrics.map(([label, value, I]) => (
        <article key={label}>
          <div className="tile-icon">
            <I size={20} />
          </div>
          <small>{label}</small>
          <Metric value={value} />
        </article>
      ))}
    </div>
  );
}
function Metric({ value }: { value: number | string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (
      !ref.current ||
      typeof value !== "number" ||
      value < 2 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const node = ref.current,
      start = performance.now();
    let frame = 0;
    function draw(time: number) {
      const progress = Math.max(0, Math.min(1, (time - start) / 450));
      node.textContent = String(
        Math.round(valueAsNumber * (1 - (1 - progress) ** 3)),
      );
      if (progress < 1) frame = requestAnimationFrame(draw);
    }
    const valueAsNumber = value;
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <b>
      <span aria-hidden ref={ref}>
        {value}
      </span>
      <span className="sr-only">{value}</span>
    </b>
  );
}
