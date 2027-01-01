import { type ReactNode, useEffect, useRef } from "react";
import { Dust, INK, smooth } from "../look/dust.ts";
import { letters, loose } from "../look/formations.ts";
import { lessMotion } from "../look/spring.ts";
import "./login.css";

/** The dust behind the page. If the name isn't there yet, the dust writes it first. */
function useDust(writes: boolean) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const name = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const [room, title] = [canvas.current, name.current];
    if (!room || !title || lessMotion()) return undefined;
    const dust = new Dust(room);
    const whole = () => ({ x: 0, y: 0, width: room.clientWidth, height: room.clientHeight });
    const drift = () => loose(whole());
    dust.to(drift(), 0, { during: 0 });
    let act = writes ? 0 : 2;
    let began = 0;
    let frame = 0;
    if (writes) title.style.opacity = "0";
    const tick = (at: number) => {
      began ||= at;
      const time = (at - began) / 1000;
      if (act === 0 && time > 0.35) {
        act = 1;
        dust.to(letters(title, INK.white, 0.5), time, { during: 1.1, spread: 0.5, swing: 0.5 });
      }
      if (act === 1 && time > 2.2) {
        act = 2;
        dust.to(drift(), time, { during: 2.6, spread: 1.4, swing: 0.3 });
      }
      if (writes && time < 3) title.style.opacity = String(smooth((time - 1.7) / 0.6));
      dust.tick(time);
      dust.draw(time);
      frame = requestAnimationFrame(tick);
    };
    const resized = () => {
      if (act === 2) dust.to(drift(), (performance.now() - began) / 1000, { during: 0 });
    };
    // The letters have to be there before the dust can take their form
    const begin = async () => {
      await document.fonts.ready;
      if (frame === 0) frame = requestAnimationFrame(tick);
    };
    void begin();
    window.addEventListener("resize", resized);
    return () => {
      cancelAnimationFrame(frame);
      frame = -1;
      window.removeEventListener("resize", resized);
      title.style.opacity = "";
    };
  }, [writes]);
  return { canvas, name };
}

/** The app's name, one sentence under it, and at most one button near the thumb. For the login and for a first start. */
export function Opening({ words, children, writes = false }: { words: string; children?: ReactNode; writes?: boolean }) {
  const { canvas, name } = useDust(writes);
  return (
    <main className="opening">
      <canvas ref={canvas} aria-hidden="true" />
      <div>
        <h1 ref={name}>PaperPlay</h1>
        <output>{words}</output>
      </div>
      <footer>{children}</footer>
    </main>
  );
}
