import { useEffect, useRef } from "react";

export default function LaserFlow({ surfaceRef }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = surfaceRef?.current;
    const stage = canvas?.parentElement;
    if (!canvas || !host || !stage) return undefined;
    const context = canvas.getContext("2d");
    if (!context) return undefined;

    let frame = 0;
    let animation = 0;
    let width = 0;
    let height = 0;
    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    observer.observe(host);
    resize();

    const render = () => {
      frame += 0.012;
      context.clearRect(0, 0, width, height);
      const surface = host.getBoundingClientRect();
      const target = surface.left + surface.width / 2;
      const center = Math.max(
        0,
        Math.min(width, target + Math.sin(frame) * Math.min(width * 0.025, 18)),
      );
      for (let index = 0; index < 28; index += 1) {
        const phase = (frame * 0.35 + index * 0.173) % 1;
        const y = height * phase;
        const x =
          center +
          Math.sin(index * 12.17 + frame * 2) * (12 + phase * width * 0.1);
        const alpha = (1 - phase) * 0.45;
        context.fillStyle = `rgba(185,195,255,${alpha})`;
        context.fillRect(x, y, 1.5, 1.5);
      }
      animation = window.requestAnimationFrame(render);
    };
    animation = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(animation);
      observer.disconnect();
    };
  }, [surfaceRef]);

  return (
    <div className="laser-flow-container" aria-hidden="true">
      <canvas ref={canvasRef} className="laser-flow-canvas" />
    </div>
  );
}
