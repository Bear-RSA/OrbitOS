"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Blocks, Bomb, Joystick, RotateCw, Target, Worm } from "lucide-react";

/* ------------------------------------------------------------------ */
/*  The office computers' arcade                                       */
/*                                                                     */
/*  Five small games for a break, each drawn on a canvas and played    */
/*  with the keyboard (or the buttons under it on a touch screen).    */
/*  Your best score for each stays in this browser.                    */
/* ------------------------------------------------------------------ */

export const GAMES = [
  { id: "snake", label: "Snake", icon: Worm, blurb: "Eat, grow, don't bite yourself." },
  { id: "blockfall", label: "Blockfall", icon: Blocks, blurb: "Fit the falling blocks; full rows clear." },
  { id: "bricks", label: "Brick Breaker", icon: Joystick, blurb: "Bounce the ball through every brick." },
  { id: "rally", label: "Paddle Rally", icon: Target, blurb: "First to 7 against the computer." },
  { id: "mines", label: "Mines", icon: Bomb, blurb: "Clear the field without stepping on one." },
] as const;

export type GameId = (typeof GAMES)[number]["id"];

const ink = "#e8ecff";
const dim = "#5b6283";
const bg = "#0c0f1c";

function useBest(id: GameId) {
  const key = `orbit-arcade-${id}`;
  const [best, setBest] = useState(0);
  useEffect(() => {
    setBest(Number(localStorage.getItem(key)) || 0);
  }, [key]);
  const offer = useCallback(
    (score: number) =>
      setBest((b) => {
        if (score <= b) return b;
        localStorage.setItem(key, String(score));
        return score;
      }),
    [key]
  );
  return [best, offer] as const;
}

/** Arrow keys, WASD and space, kept from scrolling the page or walking you round the office. */
function useKeys(onKey: (key: string) => void) {
  const ref = useRef(onKey);
  ref.current = onKey;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const map: Record<string, string> = { w: "up", arrowup: "up", s: "down", arrowdown: "down", a: "left", arrowleft: "left", d: "right", arrowright: "right", " ": "space", x: "rotate", enter: "enter", p: "pause" };
      const key = map[k];
      if (!key) return;
      e.preventDefault();
      e.stopPropagation();
      ref.current(key);
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, []);
}

function Shell({ title, score, best, status, onRestart, help, pad, children }: {
  title: string;
  score: number;
  best: number;
  status: string | null;
  onRestart: () => void;
  help: string;
  pad?: (key: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 overflow-auto bg-[#070912] p-4 text-white">
      <div className="flex w-full max-w-[520px] items-center justify-between text-[12px]">
        <span className="font-semibold tracking-wide">{title}</span>
        <span className="tabular-nums text-white/80">
          Score <b className="text-white">{score}</b> · Best <b className="text-white">{best}</b>
        </span>
      </div>
      <div className="relative">
        {children}
        {status && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 text-center">
            <p className="text-[18px] font-semibold">{status}</p>
            <button type="button" onClick={onRestart} className="rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-[#141826]">
              Play
            </button>
          </div>
        )}
      </div>
      <p className="text-[11px] text-white/55">{help}</p>
      {pad && (
        <div className="grid grid-cols-3 gap-1 sm:hidden">
          <span />
          <PadButton onPress={() => pad("up")} label="Up"><ArrowUp className="h-4 w-4" /></PadButton>
          <PadButton onPress={() => pad("rotate")} label="Rotate"><RotateCw className="h-4 w-4" /></PadButton>
          <PadButton onPress={() => pad("left")} label="Left"><ArrowLeft className="h-4 w-4" /></PadButton>
          <PadButton onPress={() => pad("down")} label="Down"><ArrowDown className="h-4 w-4" /></PadButton>
          <PadButton onPress={() => pad("right")} label="Right"><ArrowRight className="h-4 w-4" /></PadButton>
        </div>
      )}
    </div>
  );
}

function PadButton({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onPointerDown={(e) => (e.preventDefault(), onPress())} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 active:bg-white/25">
      {children}
    </button>
  );
}

/** A canvas drawn at the screen's sharpness. */
function useCanvas(w: number, h: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const r = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * r;
    c.height = h * r;
    c.getContext("2d")!.setTransform(r, 0, 0, r, 0, 0);
  }, [w, h]);
  return ref;
}

/* ---------------------------------------------------------------- */
/*  Snake                                                            */
/* ---------------------------------------------------------------- */

function Snake() {
  const COLS = 24;
  const ROWS = 17;
  const C = 20;
  const canvas = useCanvas(COLS * C, ROWS * C);
  const [score, setScore] = useState(0);
  const [best, offer] = useBest("snake");
  const [status, setStatus] = useState<string | null>("Snake");
  const game = useRef({ body: [[5, 8]] as number[][], dir: [1, 0], next: [1, 0], food: [15, 8], alive: false, timer: 0 });

  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const g = game.current;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, COLS * C, ROWS * C);
    ctx.fillStyle = "#ff6b8b";
    ctx.beginPath();
    ctx.arc(g.food[0] * C + C / 2, g.food[1] * C + C / 2, C / 2 - 3, 0, 7);
    ctx.fill();
    g.body.forEach(([x, y], i) => {
      ctx.fillStyle = i === 0 ? "#7cf2b1" : `hsl(${150 - i * 2}, 70%, ${55 - Math.min(20, i)}%)`;
      ctx.fillRect(x * C + 1, y * C + 1, C - 2, C - 2);
    });
  }, [canvas]);

  const place = () => {
    const g = game.current;
    for (;;) {
      const f = [Math.floor(Math.random() * COLS), Math.floor(Math.random() * ROWS)];
      if (!g.body.some(([x, y]) => x === f[0] && y === f[1])) return f;
    }
  };

  const tick = useCallback(() => {
    const g = game.current;
    if (!g.alive) return;
    g.dir = g.next;
    const head = [g.body[0][0] + g.dir[0], g.body[0][1] + g.dir[1]];
    const hit = head[0] < 0 || head[1] < 0 || head[0] >= COLS || head[1] >= ROWS || g.body.some(([x, y]) => x === head[0] && y === head[1]);
    if (hit) {
      g.alive = false;
      setStatus(`Game over · ${g.body.length - 1}`);
      offer(g.body.length - 1);
      return;
    }
    g.body.unshift(head);
    if (head[0] === g.food[0] && head[1] === g.food[1]) {
      g.food = place();
      setScore(g.body.length - 1);
    } else g.body.pop();
    draw();
    g.timer = window.setTimeout(tick, Math.max(65, 135 - (g.body.length - 1) * 2.5));
  }, [draw, offer]);

  const start = () => {
    const g = game.current;
    clearTimeout(g.timer);
    Object.assign(g, { body: [[5, 8], [4, 8], [3, 8]], dir: [1, 0], next: [1, 0], alive: true });
    g.food = place();
    setScore(0);
    setStatus(null);
    draw();
    g.timer = window.setTimeout(tick, 135);
  };

  const turn = (key: string) => {
    const g = game.current;
    const d = ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as Record<string, number[]>)[key];
    if (key === "enter" || (key === "space" && !g.alive)) return start();
    if (!d || !g.alive) return;
    if (d[0] === -g.dir[0] && d[1] === -g.dir[1]) return;
    g.next = d;
  };
  useKeys(turn);
  useEffect(() => {
    draw();
    const g = game.current;
    return () => clearTimeout(g.timer);
  }, [draw]);

  return (
    <Shell title="Snake" score={score} best={best} status={status} onRestart={start} help="Arrows or W A S D to steer · Enter to start" pad={turn}>
      <canvas ref={canvas} style={{ width: COLS * C, height: ROWS * C, maxWidth: "100%" }} className="rounded-lg ring-1 ring-white/10" />
    </Shell>
  );
}

/* ---------------------------------------------------------------- */
/*  Blockfall: falling pieces of four, full rows clear               */
/* ---------------------------------------------------------------- */

const PIECES: { cells: number[][]; colour: string }[] = [
  { cells: [[0, 1], [1, 1], [2, 1], [3, 1]], colour: "#53d8fb" },
  { cells: [[0, 0], [1, 0], [0, 1], [1, 1]], colour: "#ffd166" },
  { cells: [[1, 0], [0, 1], [1, 1], [2, 1]], colour: "#c792ea" },
  { cells: [[1, 0], [2, 0], [0, 1], [1, 1]], colour: "#7cf2b1" },
  { cells: [[0, 0], [1, 0], [1, 1], [2, 1]], colour: "#ff6b8b" },
  { cells: [[0, 0], [0, 1], [1, 1], [2, 1]], colour: "#6d8bff" },
  { cells: [[2, 0], [0, 1], [1, 1], [2, 1]], colour: "#ff9f5a" },
];

function Blockfall() {
  const W = 10;
  const H = 20;
  const C = 21;
  const SIDE = 110;
  const canvas = useCanvas(W * C + SIDE, H * C);
  const [score, setScore] = useState(0);
  const [best, offer] = useBest("blockfall");
  const [status, setStatus] = useState<string | null>("Blockfall");
  type Piece = { cells: number[][]; colour: string; x: number; y: number };
  const game = useRef({
    board: [] as (string | null)[][],
    piece: null as Piece | null,
    next: 0,
    lines: 0,
    score: 0,
    alive: false,
    last: 0,
    raf: 0,
  });

  const spawn = (i: number): Piece => ({ ...PIECES[i], cells: PIECES[i].cells.map((c) => [...c]), x: 3, y: 0 });
  const level = () => 1 + Math.floor(game.current.lines / 10);
  const fits = (p: Piece, dx = 0, dy = 0, cells = p.cells) =>
    cells.every(([cx, cy]) => {
      const x = p.x + cx + dx;
      const y = p.y + cy + dy;
      return x >= 0 && x < W && y < H && (y < 0 || !game.current.board[y][x]);
    });

  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const g = game.current;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W * C + SIDE, H * C);
    ctx.strokeStyle = "#ffffff10";
    for (let x = 0; x <= W; x++) ctx.strokeRect(x * C, 0, 0, H * C);
    const cell = (x: number, y: number, colour: string) => {
      ctx.fillStyle = colour;
      ctx.fillRect(x * C + 1, y * C + 1, C - 2, C - 2);
      ctx.fillStyle = "#ffffff30";
      ctx.fillRect(x * C + 1, y * C + 1, C - 2, 4);
    };
    g.board.forEach((row, y) => row.forEach((c, x) => c && cell(x, y, c)));
    if (g.piece) {
      // Where it would land, faintly.
      let drop = 0;
      while (fits(g.piece, 0, drop + 1)) drop++;
      for (const [cx, cy] of g.piece.cells) {
        ctx.fillStyle = "#ffffff18";
        ctx.fillRect((g.piece.x + cx) * C + 1, (g.piece.y + cy + drop) * C + 1, C - 2, C - 2);
      }
      for (const [cx, cy] of g.piece.cells) cell(g.piece.x + cx, g.piece.y + cy, g.piece.colour);
    }
    ctx.fillStyle = "#121627";
    ctx.fillRect(W * C, 0, SIDE, H * C);
    ctx.fillStyle = dim;
    ctx.font = "bold 11px system-ui";
    ctx.fillText("NEXT", W * C + 16, 24);
    const n = PIECES[g.next];
    for (const [cx, cy] of n.cells) {
      ctx.fillStyle = n.colour;
      ctx.fillRect(W * C + 16 + cx * 18, 40 + cy * 18, 16, 16);
    }
    ctx.fillStyle = dim;
    ctx.fillText("LEVEL", W * C + 16, 120);
    ctx.fillText("LINES", W * C + 16, 170);
    ctx.fillStyle = ink;
    ctx.font = "bold 20px system-ui";
    ctx.fillText(String(level()), W * C + 16, 144);
    ctx.fillText(String(g.lines), W * C + 16, 194);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas]);

  const lock = () => {
    const g = game.current;
    const p = g.piece!;
    for (const [cx, cy] of p.cells) {
      if (p.y + cy < 0) {
        g.alive = false;
        setStatus(`Game over · ${g.score}`);
        offer(g.score);
        return;
      }
      g.board[p.y + cy][p.x + cx] = p.colour;
    }
    const kept = g.board.filter((row) => row.some((c) => !c));
    const cleared = H - kept.length;
    if (cleared) {
      g.board = [...Array.from({ length: cleared }, () => Array<string | null>(W).fill(null)), ...kept];
      g.score += [0, 100, 300, 500, 800][cleared] * level();
      g.lines += cleared;
      setScore(g.score);
    }
    g.piece = spawn(g.next);
    g.next = Math.floor(Math.random() * PIECES.length);
    if (!fits(g.piece)) {
      g.alive = false;
      setStatus(`Game over · ${g.score}`);
      offer(g.score);
    }
  };

  const loop = useCallback((t: number) => {
    const g = game.current;
    if (!g.alive) return;
    g.raf = requestAnimationFrame(loop);
    const every = Math.max(90, 760 - (level() - 1) * 70);
    if (t - g.last > every) {
      g.last = t;
      if (g.piece && fits(g.piece, 0, 1)) g.piece.y++;
      else if (g.piece) lock();
    }
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw]);

  const start = () => {
    const g = game.current;
    cancelAnimationFrame(g.raf);
    g.board = Array.from({ length: H }, () => Array<string | null>(W).fill(null));
    g.piece = spawn(Math.floor(Math.random() * PIECES.length));
    g.next = Math.floor(Math.random() * PIECES.length);
    Object.assign(g, { lines: 0, score: 0, alive: true, last: performance.now() });
    setScore(0);
    setStatus(null);
    g.raf = requestAnimationFrame(loop);
  };

  const press = (key: string) => {
    const g = game.current;
    if (key === "enter" || (!g.alive && key === "space")) return start();
    const p = g.piece;
    if (!g.alive || !p) return;
    if (key === "left" && fits(p, -1)) p.x--;
    if (key === "right" && fits(p, 1)) p.x++;
    if (key === "down") {
      if (fits(p, 0, 1)) {
        p.y++;
        g.score += 1;
        setScore(g.score);
      } else lock();
    }
    if (key === "up" || key === "rotate") {
      if (p.colour === PIECES[1].colour) return draw(); // the square doesn't turn
      const size = Math.max(...p.cells.flat()) + 1;
      const turned = p.cells.map(([x, y]) => [size - 1 - y, x]);
      for (const kick of [0, -1, 1, -2, 2]) {
        if (fits(p, kick, 0, turned)) {
          p.cells = turned;
          p.x += kick;
          break;
        }
      }
    }
    if (key === "space") {
      let n = 0;
      while (fits(p, 0, 1)) {
        p.y++;
        n++;
      }
      g.score += n * 2;
      setScore(g.score);
      lock();
    }
    draw();
  };
  useKeys(press);
  useEffect(() => {
    game.current.board = Array.from({ length: H }, () => Array<string | null>(W).fill(null));
    draw();
    const g = game.current;
    return () => {
      g.alive = false;
      cancelAnimationFrame(g.raf);
    };
  }, [draw]);

  return (
    <Shell title="Blockfall" score={score} best={best} status={status} onRestart={start} help="← → move · ↑ or X turn · ↓ drop a row · Space drop · Enter to start" pad={press}>
      <canvas ref={canvas} style={{ width: W * C + SIDE, height: H * C, maxWidth: "100%" }} className="rounded-lg ring-1 ring-white/10" />
    </Shell>
  );
}

/* ---------------------------------------------------------------- */
/*  Brick Breaker                                                    */
/* ---------------------------------------------------------------- */

function Bricks() {
  const W = 480;
  const H = 360;
  const canvas = useCanvas(W, H);
  const [score, setScore] = useState(0);
  const [best, offer] = useBest("bricks");
  const [status, setStatus] = useState<string | null>("Brick Breaker");
  const game = useRef({ px: W / 2, bx: W / 2, by: H - 40, vx: 3, vy: -3, bricks: [] as { x: number; y: number; hit: boolean; c: string }[], lives: 3, score: 0, alive: false, held: 0, raf: 0, stuck: true });

  const reset = () => {
    const g = game.current;
    g.bricks = [];
    const colours = ["#ff6b8b", "#ff9f5a", "#ffd166", "#7cf2b1", "#53d8fb", "#c792ea"];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) g.bricks.push({ x: 12 + c * 46, y: 40 + r * 18, hit: false, c: colours[r] });
  };

  const loop = useCallback(() => {
    const g = game.current;
    if (!g.alive) return;
    g.raf = requestAnimationFrame(loop);
    g.px = Math.max(40, Math.min(W - 40, g.px + g.held * 7));
    if (g.stuck) {
      g.bx = g.px;
      g.by = H - 30;
    } else {
      g.bx += g.vx;
      g.by += g.vy;
      if (g.bx < 6 || g.bx > W - 6) g.vx *= -1;
      if (g.by < 6) g.vy = Math.abs(g.vy);
      if (g.by > H - 26 && g.by < H - 14 && Math.abs(g.bx - g.px) < 46 && g.vy > 0) {
        const off = (g.bx - g.px) / 46;
        const speed = Math.min(7.5, Math.hypot(g.vx, g.vy) * 1.02);
        g.vx = speed * off;
        g.vy = -Math.sqrt(Math.max(4, speed * speed - g.vx * g.vx));
      }
      for (const b of g.bricks) {
        if (b.hit || g.bx < b.x - 5 || g.bx > b.x + 47 || g.by < b.y - 5 || g.by > b.y + 19) continue;
        b.hit = true;
        g.vy *= -1;
        g.score += 10;
        setScore(g.score);
        break;
      }
      if (g.bricks.every((b) => b.hit)) {
        reset();
        g.stuck = true;
      }
      if (g.by > H + 10) {
        g.lives--;
        g.stuck = true;
        if (g.lives <= 0) {
          g.alive = false;
          setStatus(`Game over · ${g.score}`);
          offer(g.score);
        }
      }
    }
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    for (const b of g.bricks) {
      if (b.hit) continue;
      ctx.fillStyle = b.c;
      ctx.fillRect(b.x, b.y, 42, 14);
    }
    ctx.fillStyle = ink;
    ctx.fillRect(g.px - 40, H - 20, 80, 8);
    ctx.beginPath();
    ctx.arc(g.bx, g.by, 6, 0, 7);
    ctx.fill();
    ctx.fillStyle = dim;
    ctx.font = "bold 11px system-ui";
    ctx.fillText(`LIVES ${g.lives}`, 12, 22);
    if (g.stuck && g.alive) ctx.fillText("SPACE TO SERVE", W / 2 - 46, H / 2);
  }, [canvas, offer]);

  const start = () => {
    const g = game.current;
    cancelAnimationFrame(g.raf);
    reset();
    Object.assign(g, { lives: 3, score: 0, alive: true, stuck: true, vx: 3, vy: -3.6 });
    setScore(0);
    setStatus(null);
    g.raf = requestAnimationFrame(loop);
  };
  const press = (key: string) => {
    const g = game.current;
    if (key === "enter" || (!g.alive && key === "space")) return start();
    if (key === "space" || key === "up") {
      if (g.stuck) {
        g.stuck = false;
        g.vx = (Math.random() - 0.5) * 4;
        g.vy = -3.6;
      }
    }
    if (key === "left") g.held = -1;
    if (key === "right") g.held = 1;
  };
  useKeys(press);
  useEffect(() => {
    const up = (e: KeyboardEvent) => {
      if (/arrowleft|arrowright|^a$|^d$/i.test(e.key)) game.current.held = 0;
    };
    window.addEventListener("keyup", up);
    const g = game.current;
    return () => {
      window.removeEventListener("keyup", up);
      g.alive = false;
      cancelAnimationFrame(g.raf);
    };
  }, []);

  return (
    <Shell title="Brick Breaker" score={score} best={best} status={status} onRestart={start} help="Mouse or ← → to move · Space to serve">
      <canvas
        ref={canvas}
        style={{ width: W, height: H, maxWidth: "100%" }}
        className="rounded-lg ring-1 ring-white/10"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          game.current.px = ((e.clientX - r.left) / r.width) * W;
        }}
        onPointerDown={() => press("space")}
      />
    </Shell>
  );
}

/* ---------------------------------------------------------------- */
/*  Paddle Rally: you against the computer                           */
/* ---------------------------------------------------------------- */

function Rally() {
  const W = 480;
  const H = 320;
  const canvas = useCanvas(W, H);
  const [score, setScore] = useState(0);
  const [best, offer] = useBest("rally");
  const [status, setStatus] = useState<string | null>("Paddle Rally");
  const game = useRef({ me: H / 2, cpu: H / 2, bx: W / 2, by: H / 2, vx: 4, vy: 2, mine: 0, theirs: 0, held: 0, alive: false, raf: 0 });

  const serve = (towards: number) => {
    const g = game.current;
    Object.assign(g, { bx: W / 2, by: H / 2, vx: 4 * towards, vy: (Math.random() - 0.5) * 5 });
  };
  const loop = useCallback(() => {
    const g = game.current;
    if (!g.alive) return;
    g.raf = requestAnimationFrame(loop);
    g.me = Math.max(32, Math.min(H - 32, g.me + g.held * 6));
    // The computer follows the ball, but no faster than a person could.
    g.cpu += Math.max(-3.6, Math.min(3.6, g.by - g.cpu));
    g.bx += g.vx;
    g.by += g.vy;
    if (g.by < 6 || g.by > H - 6) g.vy *= -1;
    const paddle = (px: number, py: number, dir: number) => {
      if (Math.abs(g.bx - px) < 8 && Math.abs(g.by - py) < 34 && Math.sign(g.vx) !== dir) {
        g.vx = -g.vx * 1.05;
        g.vx = Math.sign(g.vx) * Math.min(10, Math.abs(g.vx));
        g.vy += (g.by - py) * 0.12;
      }
    };
    paddle(20, g.me, 1);
    paddle(W - 20, g.cpu, -1);
    if (g.bx < -10) {
      g.theirs++;
      serve(1);
    }
    if (g.bx > W + 10) {
      g.mine++;
      setScore(g.mine);
      serve(-1);
    }
    if (g.mine >= 7 || g.theirs >= 7) {
      g.alive = false;
      setStatus(g.mine >= 7 ? `You win ${g.mine}–${g.theirs}` : `Computer wins ${g.theirs}–${g.mine}`);
      offer(g.mine * 10 - g.theirs);
    }
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ffffff18";
    for (let y = 0; y < H; y += 20) ctx.fillRect(W / 2 - 1, y, 2, 10);
    ctx.fillStyle = ink;
    ctx.fillRect(14, g.me - 30, 8, 60);
    ctx.fillRect(W - 22, g.cpu - 30, 8, 60);
    ctx.fillRect(g.bx - 5, g.by - 5, 10, 10);
    ctx.font = "bold 36px system-ui";
    ctx.fillStyle = "#ffffff40";
    ctx.fillText(String(g.mine), W / 2 - 50, 46);
    ctx.fillText(String(g.theirs), W / 2 + 28, 46);
  }, [canvas, offer]);

  const start = () => {
    const g = game.current;
    cancelAnimationFrame(g.raf);
    Object.assign(g, { mine: 0, theirs: 0, alive: true, me: H / 2, cpu: H / 2 });
    serve(Math.random() < 0.5 ? 1 : -1);
    setScore(0);
    setStatus(null);
    g.raf = requestAnimationFrame(loop);
  };
  const press = (key: string) => {
    const g = game.current;
    if (key === "enter" || (!g.alive && key === "space")) return start();
    if (key === "up") g.held = -1;
    if (key === "down") g.held = 1;
  };
  useKeys(press);
  useEffect(() => {
    const up = (e: KeyboardEvent) => {
      if (/arrowup|arrowdown|^w$|^s$/i.test(e.key)) game.current.held = 0;
    };
    window.addEventListener("keyup", up);
    const g = game.current;
    return () => {
      window.removeEventListener("keyup", up);
      g.alive = false;
      cancelAnimationFrame(g.raf);
    };
  }, []);

  return (
    <Shell title="Paddle Rally" score={score} best={best} status={status} onRestart={start} help="Mouse or ↑ ↓ (W S) to move · first to 7">
      <canvas
        ref={canvas}
        style={{ width: W, height: H, maxWidth: "100%" }}
        className="rounded-lg ring-1 ring-white/10"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          game.current.me = ((e.clientY - r.top) / r.height) * H;
        }}
      />
    </Shell>
  );
}

/* ---------------------------------------------------------------- */
/*  Mines                                                            */
/* ---------------------------------------------------------------- */

function Mines() {
  const N = 10;
  const MINES = 14;
  type Cell = { mine: boolean; open: boolean; flag: boolean; near: number };
  const fresh = () => Array.from({ length: N * N }, (): Cell => ({ mine: false, open: false, flag: false, near: 0 }));
  const [cells, setCells] = useState<Cell[]>(fresh);
  const [state, setState] = useState<"ready" | "playing" | "won" | "lost">("ready");
  const [started, setStarted] = useState(0);
  const [now, setNow] = useState(0);
  const [best, offer] = useBest("mines");

  useEffect(() => {
    if (state !== "playing") return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [state]);

  const around = (i: number) => {
    const x = i % N;
    const y = Math.floor(i / N);
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx;
        const Y = y + dy;
        if ((dx || dy) && X >= 0 && Y >= 0 && X < N && Y < N) out.push(Y * N + X);
      }
    return out;
  };

  const open = (i: number) => {
    if (state === "won" || state === "lost") return;
    let next = cells.map((c) => ({ ...c }));
    if (state === "ready") {
      // The first click is never a mine, nor next to one.
      const safe = new Set([i, ...around(i)]);
      const spots = [...Array(N * N).keys()].filter((k) => !safe.has(k)).sort(() => Math.random() - 0.5).slice(0, MINES);
      next = fresh();
      for (const k of spots) next[k].mine = true;
      next.forEach((c, k) => (c.near = around(k).filter((j) => next[j].mine).length));
      setState("playing");
      setStarted(Date.now());
      setNow(Date.now());
    }
    if (next[i].flag || next[i].open) return;
    if (next[i].mine) {
      next.forEach((c) => c.mine && (c.open = true));
      setCells(next);
      setState("lost");
      return;
    }
    const stack = [i];
    while (stack.length) {
      const k = stack.pop()!;
      if (next[k].open || next[k].flag) continue;
      next[k].open = true;
      if (next[k].near === 0) stack.push(...around(k));
    }
    setCells(next);
    if (next.filter((c) => !c.open).length === MINES) {
      setState("won");
      offer(Math.max(1, 1000 - Math.floor((Date.now() - started) / 1000) * 5));
    }
  };
  const flag = (i: number) => {
    if (state !== "playing" || cells[i].open) return;
    setCells(cells.map((c, k) => (k === i ? { ...c, flag: !c.flag } : c)));
  };
  const restart = () => {
    setCells(fresh());
    setState("ready");
  };
  const secs = state === "playing" || state === "won" ? Math.floor((now - started) / 1000) : 0;
  const colours = ["", "#53d8fb", "#7cf2b1", "#ff6b8b", "#c792ea", "#ff9f5a", "#ffd166", "#e8ecff", "#e8ecff"];

  return (
    <Shell
      title="Mines"
      score={secs}
      best={best}
      status={state === "won" ? `Cleared in ${secs}s` : state === "lost" ? "Boom" : null}
      onRestart={restart}
      help="Click to open · right-click (or long-press) to flag · score is time"
    >
      <div className="grid gap-[3px] rounded-lg bg-[#121627] p-2 ring-1 ring-white/10" style={{ gridTemplateColumns: `repeat(${N}, 34px)` }}>
        {cells.map((c, i) => (
          <button
            key={i}
            type="button"
            onClick={() => open(i)}
            onContextMenu={(e) => {
              e.preventDefault();
              flag(i);
            }}
            className={c.open ? "h-[34px] rounded-[5px] bg-[#0c0f1c] text-[14px] font-bold" : "h-[34px] rounded-[5px] bg-[#2a3150] text-[14px] hover:bg-[#36406a]"}
            style={{ color: c.open && !c.mine ? colours[c.near] : undefined }}
            aria-label={c.open ? (c.mine ? "Mine" : `${c.near} near`) : c.flag ? "Flagged" : "Closed"}
          >
            {c.open ? (c.mine ? "💥" : c.near || "") : c.flag ? "🚩" : ""}
          </button>
        ))}
      </div>
      <p className="mt-2 text-center text-[11px] text-white/55">{MINES - cells.filter((c) => c.flag).length} mines left</p>
    </Shell>
  );
}

export function Arcade({ game, onPick }: { game: GameId | null; onPick: (id: GameId | null) => void }) {
  if (game === "snake") return <Snake />;
  if (game === "blockfall") return <Blockfall />;
  if (game === "bricks") return <Bricks />;
  if (game === "rally") return <Rally />;
  if (game === "mines") return <Mines />;
  return (
    <div className="grid h-full content-start gap-3 overflow-auto bg-[#070912] p-6 sm:grid-cols-2 lg:grid-cols-3">
      {GAMES.map(({ id, label, icon: Icon, blurb }) => (
        <button key={id} type="button" onClick={() => onPick(id)} className="flex items-center gap-3 rounded-xl bg-white/5 p-4 text-left text-white ring-1 ring-white/10 transition-colors hover:bg-white/10">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
            <Icon className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-[13px] font-semibold">{label}</span>
            <span className="block text-[11px] text-white/60">{blurb}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
