import { useEffect, useRef, useState } from "react";
import "./splash.css";

export const SPLASH_MS = 5500;
const LINE = "Hey recruiter, don't take tension. I'm here to ease your work.";
type Phase = "ring" | "emerge" | "talk" | "out";

export default function Splash({ onDone }: { onDone: () => void }) {
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [phase, setPhase] = useState<Phase>(reduce ? "talk" : "ring");
  const [typed, setTyped] = useState(reduce ? LINE : "");
  const doneRef = useRef(false);
  const callbackRef = useRef(onDone);
  callbackRef.current = onDone;
  const finishRef = useRef<() => void>(() => undefined);
  finishRef.current = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    callbackRef.current();
  };

  useEffect(() => {
    if (reduce) {
      const t = setTimeout(() => finishRef.current(), 1500);
      return () => clearTimeout(t);
    }
    const timers = [
      setTimeout(() => setPhase("emerge"), 1300),
      setTimeout(() => setPhase("talk"), 2500),
      setTimeout(() => setPhase("out"), SPLASH_MS - 500),
      setTimeout(() => finishRef.current(), SPLASH_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [onDone, reduce]);

  useEffect(() => {
    if (phase !== "talk" || reduce) return;
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setTyped(LINE.slice(0, i));
      if (i >= LINE.length) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [phase, reduce]);

  return (
    <div
      className={`splash ${phase}`}
      onClick={() => finishRef.current()}
      role="presentation"
    >
      <div className="stage">
        <svg className="ring" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="44" />
        </svg>
        <div className="lift">
          <span className="word">Tech</span>
        </div>
        <div className="bubble" aria-live="polite">
          {typed}
          <i className="caret" />
        </div>
      </div>
      <span className="skip">Click to skip</span>
    </div>
  );
}
