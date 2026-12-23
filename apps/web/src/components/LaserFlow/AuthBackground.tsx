import { lazy, Suspense, useEffect, useState, type RefObject } from "react";
import "./LaserFlow.css";

const LaserFlow = lazy(() => import("./LaserFlow.jsx"));

type Props = { surfaceRef: RefObject<HTMLElement | null> };

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

export default function AuthBackground({ surfaceRef }: Props) {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setVisible(document.visibilityState === "visible");
      setEnabled(!motion.matches && hasWebGL2());
    };
    update();
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return (
    <div className="absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      {visible && enabled ? (
        <Suspense fallback={<div className="auth-static-beam" />}>
          <LaserFlow surfaceRef={surfaceRef} />
        </Suspense>
      ) : (
        <div className="auth-static-beam" />
      )}
    </div>
  );
}
