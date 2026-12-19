import { preferences } from "../services/storage";
import { useState, useEffect } from "react";
import { Volume2, VolumeX, Settings2, Flame } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import "../smart.css";
const sounds: Record<string, number[]> = {
  select: [510],
  yes: [660, 988],
  no: [392, 330],
  3: [523, 659, 784],
  5: [587, 740, 880, 1175],
  10: [523, 784, 988, 1047],
  20: [659, 784, 988, 1319],
  30: [587, 880, 1175, 1480],
  50: [523, 659, 784, 1047, 1319],
  100: [587, 740, 880, 1175, 1480, 1760],
  up: [523, 659, 784, 1047, 1568],
  badge: [784, 988, 1319],
  goal: [659, 880, 1319],
  finish: [523, 659, 784, 988, 1047],
  warning: [440, 440],
};
let ctx: AudioContext | undefined,
  bus: GainNode | undefined,
  last = "",
  when = 0;
let volume = Number(preferences.getItem("fox-volume") ?? 0.35),
  mute = preferences.getItem("fox-mute") === "1";
export function unlock() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  } catch {}
}
export function play(name: string) {
  if (
    mute ||
    !volume ||
    !sounds[name] ||
    (last === name && performance.now() - when < 130)
  )
    return;
  unlock();
  if (!ctx) return;
  last = name;
  when = performance.now();
  const c = ctx,
    t = c.currentTime;
  bus?.disconnect();
  bus = c.createGain();
  bus.gain.value = volume * 0.27;
  bus.connect(c.destination);
  sounds[name].forEach((hz, i) => {
    const o = c.createOscillator(),
      gain = c.createGain(),
      start = t + i * 0.085,
      duration = name === "select" ? 0.055 : 0.21;
    o.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.85, start + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    o.connect(gain);
    gain.connect(bus!);
    o.onended = () => {
      o.disconnect();
      gain.disconnect();
    };
    o.start(start);
    o.stop(start + duration);
  });
}
export function AudioControls() {
  const [off, set] = useState(mute),
    [v, change] = useState(volume);
  useEffect(() => {
    document.addEventListener("pointerdown", unlock);
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
      const old = ctx;
      ctx = undefined;
      setTimeout(() => void old?.close(), 750);
    };
  }, []);
  return (
    <div className="sound">
      <button
        aria-label={off ? "Bật âm thanh" : "Tắt âm thanh"}
        onClick={() => {
          mute = !mute;
          set(mute);
          preferences.setItem("fox-mute", mute ? "1" : "0");
          if (mute) bus?.disconnect();
          else play("yes");
        }}
      >
        {off ? <VolumeX /> : <Volume2 />}
      </button>
      <details>
        <summary aria-label="Cài đặt âm thanh">
          <Settings2 />
        </summary>
        <section>
          <label>
            Âm lượng · {Math.round(v * 100)}%
            <input
              type="range"
              min="0"
              max="1"
              step=".05"
              value={v}
              onChange={(e) => {
                volume = +e.target.value;
                change(volume);
                preferences.setItem("fox-volume", String(volume));
              }}
            />
          </label>
          <button disabled={off} onClick={() => play("yes")}>
            Nghe thử
          </button>
        </section>
      </details>
    </div>
  );
}
export function Foxy({
  pose = 0,
  size = 86,
}: {
  pose?: number;
  size?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      role="img"
      aria-label="Foxy"
      key={pose}
      className="foxy"
      style={{
        width: size,
        height: size,
        backgroundPosition:
          ((pose % 4) * 100) / 3 + "% " + Math.floor(pose / 4) * 50 + "%",
      }}
      initial={reduced ? false : { scale: 0.92, y: 4 }}
      animate={{ scale: 1, y: 0 }}
    />
  );
}
export const milestones: Record<number, string> = {
  3: "Khởi động",
  5: "Tăng tốc",
  10: "Bùng cháy",
  20: "Siêu chuỗi",
  30: "Bậc thầy",
  50: "Huyền thoại",
  100: "Fox Master",
};
export function Combo({ value, best }: { value: number; best: number }) {
  const next = Object.keys(milestones)
    .map(Number)
    .find((n) => n > value);
  return (
    <div className="chain">
      <strong key={value}>
        <Flame size={21} fill="#f97316" color="#f97316" /> Combo {value}
      </strong>
      <small>Kỷ lục {best}</small>
      <span>
        {next ? "Mốc " + next + " · " + milestones[next] : "Fox Master"}
      </span>
      <progress aria-label="Tiến độ combo" max={next ?? 100} value={value} />
    </div>
  );
}
export function Party() {
  return (
    <div className="party" aria-hidden>
      {Array.from({ length: 22 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 100) + "%",
            background: ["#f97316", "#2563eb", "#eab308", "#16a34a"][i % 4],
            animationDelay: (i % 5) * 0.035 + "s",
          }}
        />
      ))}
    </div>
  );
}
export type Level = {
  xp: number;
  level: number;
  title: string;
  progress: number;
  required: number;
};
export function LevelBar({ data: d }: { data: Level }) {
  return (
    <div className="xp">
      <strong>
        Cấp {d.level} · {d.title}
      </strong>
      <span>{d.xp} XP</span>
      <progress
        aria-label="Tiến độ lên cấp"
        value={d.progress}
        max={d.required}
      />
      <small>Còn {d.required - d.progress} XP để lên cấp</small>
    </div>
  );
}
