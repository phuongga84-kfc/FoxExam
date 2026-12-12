import { useState } from "react";
import type { Stats } from "../types";
import { ChartNoAxesCombined, ChartPie } from "lucide-react";
const colors = ["#f97376", "#f59e0b", "#6366f1", "#2563eb", "#10b981"];
function calendar(days: number) {
  const now = Date.now() + 7 * 3600000;
  return Array.from({ length: days }, (_, i) =>
    new Date(now - (days - i - 1) * 86400000).toISOString().slice(0, 10),
  );
}
export function Insights({ data }: { data: Stats }) {
  const [days, change] = useState(30);
  const [hover, select] = useState<number | null>(null);
  const values = new Map(data.timeline.map((x) => [x._id, x.count]));
  const series = calendar(days).map((day) => ({
    day,
    count: values.get(day) ?? 0,
  }));
  const peak = Math.max(...series.map((x) => x.count));
  const step = Math.ceil(peak / 4) || 1;
  const buckets = colors.map((color, i) => ({
    color,
    count: data.distribution.find((x) => x._id === i)?.count ?? 0,
    label: i * 20 + "–" + (i + 1) * 20 + "%",
  }));
  let offset = 0;
  const segments = buckets.map((b) => {
    const start = offset;
    offset += (100 * b.count) / (data.graded || 1);
    return b.color + " " + start + "% " + offset + "%";
  });
  return (
    <>
      <section className="panel chart">
        <div className="section-title">
          <h2>Lượt làm bài</h2>
          <select
            aria-label="Khoảng thời gian biểu đồ"
            value={days}
            onChange={(e) => change(+e.target.value)}
          >
            {[7, 14, 30].map((n) => (
              <option key={n} value={n}>
                {n} ngày qua
              </option>
            ))}
          </select>
        </div>
        <small className="legend">Số lượt bắt đầu theo ngày</small>
        <div className="plot">
          {[4, 3, 2, 1, 0].map((i) => (
            <span key={i} style={{ bottom: i * 25 + "%" }}>
              {step * i}
            </span>
          ))}
          {series.map(({ day, count }, i) => {
            const label = day.slice(5).split("-").reverse().join("/");
            return (
              <div
                key={day}
                className="column"
                tabIndex={peak ? 0 : undefined}
                aria-label={label + " · " + count + " lượt"}
                role="img"
              >
                <i style={{ height: (count / (4 * step)) * 100 + "%" }} />
                {i % Math.ceil(days / 5) === 0 && <small>{label}</small>}
                <b
                  style={{
                    left: i < days / 3 ? "0" : undefined,
                    right: i > (days * 2) / 3 ? "0" : undefined,
                  }}
                >
                  {label} · {count} lượt
                </b>
              </div>
            );
          })}
          {!peak && (
            <div className="no-series">
              <ChartNoAxesCombined />
              Chưa có lượt làm bài
            </div>
          )}
        </div>
      </section>
      <section className="panel chart">
        <h2>Phân bố điểm</h2>
        <small>Tỷ lệ điểm đạt được trên điểm tối đa</small>
        <div className="breakdown">
          <div
            className="donut"
            style={{
              background: data.graded
                ? "conic-gradient(" + segments.join(",") + ")"
                : "var(--line)",
            }}
          >
            <div>
              {!data.graded ? (
                <ChartPie />
              ) : hover === null ? (
                data.graded
              ) : (
                buckets[hover].count
              )}
              <small>
                {hover === null ? "Bài đã chấm" : buckets[hover].label}
              </small>
            </div>
          </div>
          <div>
            {buckets.map(({ color, label, count }, i) => (
              <div
                className="bucket"
                key={label}
                tabIndex={0}
                onMouseEnter={() => select(i)}
                onMouseLeave={() => select(null)}
                onFocus={() => select(i)}
                onBlur={() => select(null)}
              >
                <i style={{ background: color }} />
                {label}
                <strong>{count}</strong>
                <span>
                  {data.graded
                    ? Math.round((count / data.graded) * 100) + "% số bài"
                    : "Chưa có bài đã chấm"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
