import * as T from "three";

import type { AvatarLook } from "@/lib/office/avatar";
import { lookKey } from "@/lib/office/avatar";
import { outfitById } from "@/lib/office/outfits";
import type { Presence } from "@/lib/members/presence";
import { presenceLabel, presenceTone } from "@/lib/members/presence";
import type { OfficeTheme } from "@/lib/office/themes";
import { inkOn } from "@/lib/office/themes";
import { emoteOf, isFresh, SPOT_WRITE_MS, type EmoteId, type OfficeSpot } from "@/lib/office/spots";
import { LOUNGE_LAYOUT, type HrOffice, type WorldPlan, type WorldSeat } from "@/lib/office/world-plan";

/** What every room in a wing has: where it is, which side, front or back. */
type WingRoomShape = HrOffice;

/* ------------------------------------------------------------------ */
/*  The 3D office                                                      */
/*                                                                     */
/*  Draws a `WorldPlan` with three.js: the building, everyone where    */
/*  the plan puts them, and you, whom you walk round by clicking the   */
/*  floor or with W A S D, and sit in any free chair.                  */
/*                                                                     */
/*  Built from the OrbitOS office prototype: its furniture, figures,   */
/*  walking and seating, with the floor plan, the people and the look  */
/*  now coming from the page instead of a fixed demo.                  */
/*                                                                     */
/*  Imperative on purpose. The page hands over the plan, the people    */
/*  and the look with `update`, and drives the camera and your figure  */
/*  through the returned controls; nothing here re-renders React. Name */
/*  tags are HTML buttons in `labelLayer`, moved every frame.          */
/* ------------------------------------------------------------------ */

export interface ScenePerson {
  id: string;
  name: string;
  look: AvatarLook;
  presence: Presence;
}

export interface SceneLook {
  theme: OfficeTheme;
  themeKey: string;
  accent: string;
  logo: string | null;
  showName: boolean;
  businessName: string;
}

/** A computer on a desk, and whose it is. The HR desk's opens HR rather than a desktop. */
export interface Computer {
  ownerId: string | null;
  label: string;
  kind?: "hr";
}

export interface SeatState {
  selected: string | null;
  pending: string | null;
  seated: string | null;
}

export interface SceneCallbacks {
  onSelectPerson: (id: string) => void;
  onSelectSeat: (seatId: string) => void;
  onSeatState: (state: SeatState) => void;
  onNotice: (message: string) => void;
  /** A computer was clicked. */
  onComputer: (computer: Computer) => void;
  /** Where you are now, to share: sent as you move (at most every few hundred ms), when you stop, and when you emote. */
  onMove?: (spot: Omit<OfficeSpot, "at">) => void;
}

export interface OfficeScene {
  update: (plan: WorldPlan, people: Map<string, ScenePerson>, look: SceneLook) => void;
  setViewerLook: (look: AvatarLook) => void;
  zoomBy: (factor: number) => void;
  resetView: () => void;
  selectSeat: (seatId: string | null) => void;
  takeSeat: (seatId: string) => void;
  standUp: () => void;
  cancelWalk: () => void;
  walkToPerson: (id: string) => void;
  walkTo: (x: number, z: number) => void;
  /** Bring a spot to the middle of the screen, closer up. */
  focusOn: (x: number, z: number, zoom?: number) => void;
  /** Free seats and who holds the rest, for the Seats panel. */
  seats: () => { seat: WorldSeat; occupiedBy: string | null }[];
  /** Where everyone else is standing, as they share it; people without a fresh spot stay where the plan puts them. */
  setSpots: (spots: Map<string, OfficeSpot>) => void;
  /** Play an emote on your figure, and share it. */
  emote: (id: EmoteId) => void;
  /** Stop drawing while something covers the whole office (the computer), and start again after. */
  setPaused: (paused: boolean) => void;
  dispose: () => void;
}

/* ---------- small helpers ---------- */

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const pi = Math.PI;

/** A repeatable random sequence, so a rebuilt office looks the same. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A colour darkened (f < 1) or lightened (f > 1), as "#rrggbb". */
function shade(hex: string, f: number): string {
  const c = new T.Color(hex);
  if (f < 1) c.multiplyScalar(f);
  else c.lerp(new T.Color("#ffffff"), Math.min(1, f - 1));
  return `#${c.getHexString()}`;
}

const rgbToHex = (rgb: string) => {
  const [r, g, b] = rgb.split(" ").map(Number);
  return `#${[r, g, b].map((n) => Math.max(0, Math.min(255, n | 0)).toString(16).padStart(2, "0")).join("")}`;
};

interface Actor {
  id: string;
  g: T.Group;
  body: T.Group;
  head: T.Group;
  legs: T.Group[];
  knees: T.Group[];
  arms: T.Group[];
  lookKey: string;
  seatId: string | null;
  wave: number;
  label: HTMLButtonElement;
  presence: Presence;
  disposables: T.BufferGeometry[];
  name: string;
  /** Someone else's walk to where they last said they were. */
  route: T.Vector3[];
  /** Where they are headed, and the chair to sit in on arrival. */
  goal: { x: number; z: number; angle: number; seatId: string | null } | null;
  moving: boolean;
  /** 0 standing, 1 seated, eased between. */
  pose: number;
  emote: { id: EmoteId; start: number; until: number } | null;
  /** The last emote number seen from their spot, so each plays once. */
  emoteN: number;
}

interface SeatSlot {
  seat: WorldSeat;
  /** The chair's group, for clicks; null for sofa places. */
  g: T.Group | null;
  occupiedBy: string | null;
}

export function createOfficeScene(
  canvas: HTMLCanvasElement,
  labelLayer: HTMLElement,
  viewerId: string,
  callbacks: SceneCallbacks
): OfficeScene {
  const render = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  render.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
  render.shadowMap.enabled = true;
  render.shadowMap.type = T.PCFShadowMap;

  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-10, 10, 8, -8, 0.1, 160);
  const sun = new T.DirectionalLight(0xffedd7, 2);
  sun.position.set(0, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00025;
  const hemi = new T.HemisphereLight(0xfffaff, 0xffdfeb, 1.85);
  scene.add(sun, sun.target, hemi);

  /* Shared shapes: every box, ball and cylinder is one of these, scaled. */
  const cube = new T.BoxGeometry();
  const ball = new T.SphereGeometry(0.5, 14, 10);
  const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 24);
  const mats = new Map<string, T.Material>();
  const shade_ = new T.MeshBasicMaterial({ color: 0x391934, transparent: true, opacity: 0.13, depthWrite: false });

  let glowAccent: string | null = null;
  function mat(colour: string | number): T.Material {
    const hex = typeof colour === "number" ? `#${colour.toString(16).padStart(6, "0")}` : colour;
    const key = hex;
    let m = mats.get(key);
    if (!m) {
      m = new T.MeshStandardMaterial({ color: hex });
      mats.set(key, m);
    }
    return m;
  }
  function glowMat(hex: string): T.Material {
    const key = `glow${hex}`;
    let m = mats.get(key);
    if (!m) {
      m = new T.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.9 });
      mats.set(key, m);
    }
    return m;
  }

  function group(p: T.Object3D, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  }
  function mesh(p: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, c: string | number | T.Material, geo: T.BufferGeometry = cube) {
    const m = new T.Mesh(geo, c instanceof T.Material ? c : mat(c));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = m.receiveShadow = true;
    p.add(m);
    return m;
  }
  const b = mesh;
  const s = (p: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, c: string | number | T.Material) => mesh(p, x, y, z, w, h, d, c, ball);
  const cy = (p: T.Object3D, x: number, y: number, z: number, w: number, h: number, c: string | number | T.Material) => mesh(p, x, y, z, w, h, w, c, cylinder);

  /* ---------- the building, rebuilt when its shape or look changes ---------- */

  let building = group(scene);
  let buildKey = "";
  let textures: T.Texture[] = [];
  let textureMats: T.Material[] = [];
  let ownGeometries: T.BufferGeometry[] = [];
  let blocks: [number, number, number, number][] = [];
  let halfW = 13.2;
  let halfD = 8.2;
  const slots = new Map<string, SeatSlot>();
  const chairLookup = new Map<T.Object3D, string>();
  let screens = new Map<string, T.Mesh>();
  const computers = new Map<T.Object3D, Computer>();
  let screenOn: T.Material = mat("#5140a1");
  let screenOff: T.Material = mat("#333147");
  let roomTags: { el: HTMLDivElement; x: number; z: number }[] = [];
  let officeTags: { el: HTMLDivElement; x: number; z: number; y: number; index: number }[] = [];
  /** Tags whose text never changes, like the HR office's. */
  let fixedTags: { el: HTMLDivElement; x: number; z: number; y: number }[] = [];

  function block(x: number, z: number, w: number, d: number) {
    blocks.push([x, z, w / 2 + 0.28, d / 2 + 0.28]);
  }
  function shadow(p: T.Object3D, x: number, z: number, w: number, d: number) {
    const a = cy(p, x, 0.03, z, w, 0.008, shade_);
    a.scale.z = d;
    a.castShadow = false;
  }
  function texture(w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    const el = document.createElement("canvas");
    el.width = w;
    el.height = h;
    paint(el.getContext("2d")!, w, h);
    const map = new T.CanvasTexture(el);
    map.colorSpace = T.SRGBColorSpace;
    textures.push(map);
    const material = new T.MeshBasicMaterial({ map });
    textureMats.push(material);
    return { material, canvas: el, map };
  }
  function flat(p: T.Object3D, x: number, y: number, z: number, w: number, h: number, material: T.Material, rot = 0) {
    const geo = new T.PlaneGeometry(w, h);
    ownGeometries.push(geo);
    const m = new T.Mesh(geo, material);
    p.add(m);
    m.position.set(x, y, z);
    m.rotation.y = rot;
    return m;
  }

  function disposeBuilding() {
    scene.remove(building);
    textureMats.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    textureMats = [];
    ownGeometries.forEach((g) => g.dispose());
    textures = [];
    ownGeometries = [];
    roomTags.forEach((t) => t.el.remove());
    roomTags = [];
    officeTags.forEach((t) => t.el.remove());
    officeTags = [];
    fixedTags.forEach((t) => t.el.remove());
    fixedTags = [];
  }

  function buildOffice(plan: WorldPlan, look: SceneLook) {
    disposeBuilding();
    building = group(scene);
    blocks = [];
    slots.clear();
    chairLookup.clear();
    screens = new Map();
    computers.clear();
    halfW = plan.halfW;
    halfD = plan.halfD;
    const th = look.theme;
    glowAccent = th.glow ? look.accent : null;
    const trim = glowAccent ? glowMat(glowAccent) : mat(th.trim);
    const W = halfW * 2;
    const D = halfD * 2;
    const back = -halfD;
    const rand = seeded(7);

    sun.color.set(th.sun.colour);
    sun.intensity = th.sun.intensity;
    hemi.color.set(th.ambient.colour);
    hemi.groundColor.set(th.ambient.ground);
    hemi.intensity = th.ambient.intensity;
    Object.assign(sun.shadow.camera, { left: -halfW - 7, right: halfW + 7, top: halfD + 11, bottom: -halfD - 11 });
    sun.shadow.camera.updateProjectionMatrix();

    const screenBg = th.screen ?? shade(look.accent, 0.45);
    screenOn = texture(200, 118, (c) => {
      c.fillStyle = screenBg;
      c.fillRect(0, 0, 200, 118);
      for (let j = 0; j < 7; j++) {
        c.fillStyle = ["#83e4ff", "#ffc293", "#c3a6ff"][j % 3];
        c.fillRect(16 + (j % 3) * 13, 14 + j * 13, 40 + ((j * 31) % 90), 6);
      }
    }).material;
    screenOff = mat(th.screenOff);

    /* Floor, slab and its lit edge. */
    b(building, 0, -0.1, 0, W, 0.13, D, shade(th.planks[0], 0.75));
    b(building, 0, -0.39, 0, W + 0.4, 0.67, D + 0.4, th.base);
    b(building, 0, -0.16, 0, W + 0.42, 0.12, D + 0.42, glowAccent ? glowMat(glowAccent) : mat(th.baseTrim));
    const plankRows = Math.round(D / 0.497);
    for (let row = 0; row < plankRows; row++) {
      let x = -halfW;
      while (x < halfW - 0.01) {
        const width = Math.min(halfW - x, x === -halfW ? 1 + ((row * 1.63) % 3) : 3.9);
        b(building, x + width / 2, -0.055, back + ((row + 0.5) * D) / plankRows, width - 0.012, 0.1, D / plankRows - 0.012, th.planks[(row + Math.floor(x + halfW)) % 4]);
        x += width;
      }
    }

    /* Walls: the back, and both sides alike; open to the viewer. */
    b(building, 0, 1.6, back - 0.08, W + 0.4, 3.3, 0.24, th.wallBack);
    b(building, 0, 3.28, back - 0.08, W + 0.45, 0.09, 0.29, trim);
    for (const s of [-1, 1]) {
      b(building, s * (halfW + 0.08), 1.6, 0, 0.24, 3.3, D + 0.25, th.wallSide);
      b(building, s * (halfW + 0.08), 3.28, 0, 0.29, 0.09, D + 0.37, trim);
    }

    /* The view out: sky, the city's two layers, lit windows. */
    const sky = texture(1024, 400, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, th.sky[0]);
      g.addColorStop(0.65, th.sky[1]);
      g.addColorStop(1, th.sky[2]);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let j = 0; j < 2; j++)
        for (let x = 0; x < w; x += 58) {
          const y = 140 + rand() * 170 + j * 68;
          c.fillStyle = th.city[j];
          c.fillRect(x, y, 56, 300);
          for (let k = 8; k < 48; k += 14)
            for (let t = y + 12; t < h; t += 22) {
              c.fillStyle = rand() < 0.3 ? th.cityLights : "#ffffff30";
              c.fillRect(x + k, t, 7, 10);
            }
        }
    }).material;
    const windows = (x: number, z: number, w: number, r: number) => {
      const g = group(building, x, 0, z);
      g.rotation.y = r;
      flat(g, 0, 1.77, 0, w, 2.38, sky);
      for (let i = -2; i <= 2; i++) b(g, (w * i) / 4, 1.77, 0.03, 0.085, 2.5, 0.12, th.frame);
      for (const y of [0.56, 2.54, 2.98]) b(g, 0, y, 0.04, w + 0.12, 0.08, 0.13, th.frame);
      b(g, 0, 0.51, 0.07, w + 0.21, 0.1, 0.36, th.sill);
    };
    const signX = plan.signX;
    for (let x = signX - 4.77; x - 2.72 >= -halfW - 0.01; x -= 5.71) windows(x, back + 0.07, 5.45, 0);
    for (let x = signX + 4.77; x + 2.72 <= halfW + 0.01; x += 5.71) windows(x, back + 0.07, 5.45, 0);

    /* The brand sign, between the meeting rooms. */
    b(building, signX, 1.62, back + 0.11, 3.86, 3.28, 0.17, shade(look.accent, 0.55));
    const sign = texture(760, 340, (c) => paintSign(c, look, null));
    flat(building, signX, 2.15, back + 0.21, 3.74, 1.67, sign.material);
    if (look.logo) {
      const img = new Image();
      img.onload = () => {
        paintSign(sign.canvas.getContext("2d")!, look, img);
        sign.map.needsUpdate = true;
      };
      img.src = look.logo;
    }

    /* Furniture. */
    const rug = (x: number, z: number, w: number, d: number, colour: string) => {
      b(building, x, 0.009, z, w, 0.025, d, colour);
      for (const side of [-1, 1]) b(building, x, 0.024, z + side * (d / 2 - 0.13), w - 0.23, 0.008, 0.035, th.sill);
    };
    const partition = (x: number, z: number, w: number, d: number, height: number, colour: string) => {
      b(building, x, height / 2, z, w, height, d, colour);
      b(building, x, height, z, w + 0.028, 0.065, d + 0.028, glowAccent ? trim : mat(shade(th.trim, 0.92)));
      block(x, z, w, d);
    };
    const mug = (x: number, y: number, z: number, c: string) => {
      cy(building, x, y + 0.11, z, 0.17, 0.22, c);
      cy(building, x, y + 0.222, z, 0.14, 0.01, "#633e2d");
      const geo = new T.TorusGeometry(0.058, 0.019, 8, 12);
      ownGeometries.push(geo);
      mesh(building, x + 0.1, y + 0.11, z, 1, 1, 1, c, geo);
    };
    const table = (x: number, z: number, w: number, d: number, h = 0.85) => {
      shadow(building, x, z, w * 1.13, d * 1.44);
      block(x, z, w, d);
      for (const i of [-1, 1]) for (const j of [-1, 1]) b(building, x + i * (w / 2 - 0.17), h / 2, z + j * (d / 2 - 0.15), 0.105, h, 0.105, th.frame);
      b(building, x, h, z, w, 0.12, d, th.tableTop);
    };
    const chair = (seat: WorldSeat, colour: string) => {
      shadow(building, seat.x, seat.z, 1, 0.92);
      const g = group(building, seat.x, 0, seat.z);
      g.rotation.y = seat.angle;
      cy(g, 0, 0.28, 0, 0.12, 0.48, th.frame);
      cy(g, 0, 0.07, 0, 0.63, 0.08, th.frame);
      b(g, 0, 0.54, 0, 0.78, 0.17, 0.74, colour);
      b(g, 0, 0.92, -0.32, 0.77, 0.81, 0.16, colour);
      block(seat.x, seat.z, 0.75, 0.75);
      slots.set(seat.id, { seat, g, occupiedBy: null });
      chairLookup.set(g, seat.id);
    };
    /* A computer: monitor, stand and keyboard, turned to face its chair. Its screen is clickable. */
    const pc = (x: number, z: number, key: string, computer: Computer, rot = 0) => {
      const g = group(building, x, 0, z);
      g.rotation.y = rot;
      b(g, 0, 1.16, 0, 0.1, 0.53, 0.1, th.frame);
      b(g, 0, 0.94, 0, 0.49, 0.05, 0.29, th.frame);
      const monitor = b(g, 0, 1.48, 0, 1.12, 0.7, 0.1, th.frame);
      const screen = flat(g, 0, 1.48, 0.052, 1, 0.59, screenOff);
      screens.set(key, screen);
      computers.set(screen, computer);
      computers.set(monitor, computer);
      b(g, 0, 0.94, 0.48, 0.76, 0.05, 0.24, th.sill);
    };
    const plant = (x: number, z: number, size = 1) => {
      shadow(building, x, z, 0.97 * size, 0.86 * size);
      const g = group(building, x, 0, z);
      g.scale.setScalar(size);
      cy(g, 0, 0.29, 0, 0.69, 0.56, th.plantPot);
      cy(g, 0, 0.55, 0, 0.72, 0.11, shade(th.plantPot, 1.4));
      cy(g, 0, 0.61, 0, 0.61, 0.02, "#52332a");
      for (let i = 0; i < 11; i++) {
        const a = group(g, 0, 0.59, 0);
        a.rotation.y = i * 2.4;
        s(a, 0.22, 0.46 + (i % 3) * 0.1, 0, 0.32, 1.12 + (i % 3) * 0.18, 0.19, th.leaves[i % 3]).rotation.z = -0.35 - (i % 4) * 0.15;
      }
      block(x, z, 0.6 * size, 0.6 * size);
    };
    const sofa = (x: number, z: number, a: number) => {
      const g = group(building, x, 0, z);
      g.rotation.y = a;
      shadow(g, 0, 0.11, 3.68, 1.53);
      b(g, 0, 0.34, 0, 3.1, 0.5, 1.09, th.sofa);
      b(g, 0, 0.84, -0.46, 3.12, 0.96, 0.28, th.sofa);
      for (const i of [-1, 1]) {
        b(g, i * 1.46, 0.65, 0, 0.28, 0.7, 1.18, th.sofa);
        b(g, i * 0.65, 0.64, 0.1, 1.28, 0.22, 0.87, th.cushion);
        b(g, i * 0.94, 0.95, -0.13, 0.58, 0.57, 0.26, i === 1 ? th.sill : shade(th.cushion, 1.3)).rotation.z = i * 0.24;
      }
      block(x, z, a ? 1.15 : 3.1, a ? 3.1 : 1.15);
    };
    const roomSign = (text: string, x: number, y: number, z: number, width: number, background: string) => {
      flat(
        building,
        x,
        y,
        z,
        width,
        0.45,
        texture(540, 90, (ctx) => {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, 540, 90);
          ctx.fillStyle = "#fff8fd";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          // Shrink to fit: a long room name must not run off the sign.
          let size = 43;
          ctx.font = `bold ${size}px Arial`;
          while (size > 20 && ctx.measureText(text).width > 510) {
            size -= 2;
            ctx.font = `bold ${size}px Arial`;
          }
          ctx.fillText(text, 270, 47);
        }).material
      );
    };

    /* Meeting rooms. */
    for (const room of plan.rooms) {
      const colour = th.rooms[room.colour % th.rooms.length];
      const { x, z, w, d } = room;
      rug(x, z, w - 0.22, d - 0.04, colour);
      const front = z + d / 2;
      for (const side of [-1, 1]) {
        partition(x + (side * w) / 2, z, 0.13, d, 1.1, shade(colour, 0.85));
        partition(x + (side * (w / 2 + 1.72)) / 2, front, w / 2 - 1.72, 0.13, 0.64, shade(colour, 0.95));
      }
      // On a board of its own, so the sign reads as a sign and not as a strip across the windows.
      b(building, x, 1.27, back + 0.2, 4.5, 0.62, 0.1, shade(colour, 0.4));
      roomSign(`${room.name}  ·  10 seats`, x, 1.27, back + 0.26, 4.3, shade(colour, 0.6));
      table(x, z, 5.98, 1.75);
      b(building, x, 0.922, z, 3.74, 0.04, 0.23, shade(colour, 0.5));
      for (const seat of plan.seats.filter((st) => st.areaId === room.id)) chair(seat, colour);
      for (const offset of [-2.32, -0.77, 0.77, 2.32]) {
        const side = offset < 0 ? 0.48 : -0.48;
        mug(x + offset + 0.25, 0.925, z + side, th.sill);
      }
      const tag = document.createElement("div");
      tag.className = "pointer-events-none absolute hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full px-1.5 py-0.5 text-[8px] sm:px-3 sm:py-1 sm:text-[11px] font-medium shadow-lg";
      tag.style.background = shade(colour, 0.55);
      tag.style.color = "#fff";
      labelLayer.append(tag);
      // Above the room's back wall, clear of the heads round the table.
      roomTags.push({ el: tag, x, z: z - d / 2 + 0.1 });
    }

    /* Cubicles: two matching blocks, either side of the lounge. */
    for (const side of [-1, 1] as const) {
      const cubes = plan.cubicles.filter((c) => c.side === side);
      if (!cubes.length) continue;
      const xs = cubes.map((c) => c.x);
      const zs = cubes.map((c) => c.z);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minZ = Math.min(...zs);
      const maxZ = Math.max(...zs);
      rug((minX + maxX) / 2, (minZ + maxZ) / 2 + 0.72, maxX - minX + 3.23, maxZ - minZ + 3.3, shade(th.planks[0], 0.82));
      for (const c of cubes) {
        const colour = c.rgb ? rgbToHex(c.rgb) : th.partitions[c.column % 4];
        partition(c.x, c.z - 0.72, 3.04, 0.13, 1.63, colour);
        // Each desk's wall on the wing side; the column by the lounge closes the block on its side too.
        partition(c.x + c.side * 1.54, c.z + 0.08, 0.12, 1.72, 1.46, colour);
        if (c.inner) partition(c.x - c.side * 1.54, c.z + 0.08, 0.12, 1.72, 1.46, colour);
        table(c.x, c.z, 2.86, 1.16);
        pc(c.x, c.z - 0.23, `desk-${c.index}`, { ownerId: c.ownerId, label: `Cubicle ${c.index + 1}` });
        // Papers on the wing side, the mug by the lounge: mirrored with the block.
        b(building, c.x + c.side * 0.97, 0.94, c.z + 0.24, 0.45, 0.04, 0.43, "#ffecc4");
        mug(c.x - c.side * 0.76, 0.91, c.z + 0.02, c.index % 2 ? th.cushion : th.sill);
        chair(plan.seats.find((st) => st.id === `desk-${c.index}`)!, colour);
      }
    }

    /* A room in a wing: the wall onto the floor with a door in its middle, a wall
       between it and the room behind, low rails along the outside, and a desk whose
       computer faces the chair behind it, mirrored for the left wing. */
    const wingRoom = (o: WingRoomShape, colour: string, key: string, computer: Computer) => {
      const s = o.side;
      const top = o.z - o.d / 2;
      const innerX = o.x - s * (o.w / 2 - 0.07);
      const seg = (o.d - 1.7) / 2;
      rug(o.x, o.z, o.w - 0.3, o.d - 0.3, shade(colour, 0.9));
      partition(innerX, top + seg / 2, 0.13, seg, 1.1, shade(colour, 0.85));
      partition(innerX, o.z + o.d / 2 - seg / 2, 0.13, seg, 1.1, shade(colour, 0.85));
      // The front room has the wall shared with the room behind it, and a low rail along the front.
      if (o.row > 0) {
        partition(o.x, top + 0.07, o.w, 0.13, 1.1, shade(colour, 0.85));
        partition(o.x, o.z + o.d / 2 - 0.07, o.w, 0.13, 0.64, shade(colour, 0.95));
      }
      partition(o.x + s * (o.w / 2 - 0.07), o.z, 0.13, o.d, 0.64, shade(colour, 0.95));
      table(o.x - s * 0.1, o.z, 1.05, 2.3);
      pc(o.x - s * 0.42, o.z, key, computer, s * (pi / 2));
      return top;
    };
    const wingTag = (o: WingRoomShape, colour: string) => {
      const tag = document.createElement("div");
      tag.className = "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[8px] sm:px-3 sm:py-1 sm:text-[11px] font-medium shadow-lg ring-1 ring-white/25";
      tag.style.background = shade(colour, 0.55);
      tag.style.color = "#fff";
      labelLayer.append(tag);
      /* On the room's own back wall, so there is one name per wall and no doubt whose
         room it is: high on the tall outer wall for a back room, and on the short
         wall it shares with the room behind for a front one. */
      const top = o.z - o.d / 2;
      return o.row > 0 ? { el: tag, x: o.x, z: top + 0.15, y: 0.62 } : { el: tag, x: o.x, z: top + 0.05, y: 2.25 };
    };

    /* The directors' offices, in the wings. */
    for (const o of plan.offices) {
      const s = o.side;
      const colour = th.rooms[(o.index + 1) % th.rooms.length];
      const top = wingRoom(o, colour, `office-${o.index}`, { ownerId: o.ownerId, label: `Office ${o.index + 1}` });
      mug(o.x - s * 0.1, 0.91, o.z + 0.75, th.cushion);
      b(building, o.x - s * 0.15, 0.94, o.z - 0.75, 0.4, 0.04, 0.32, "#ffecc4");
      for (const seat of plan.seats.filter((st) => st.areaId === `office-${o.index}`)) chair(seat, colour);
      plant(o.x + s * (o.w / 2 - 0.6), top + 0.6, 0.85);
      // A bookcase against the far wall.
      b(building, o.x + s * 1.6, 0.7, top + 0.32, 1.6, 1.4, 0.4, shade(th.tableTop, 0.7));
      for (const y of [0.45, 0.9, 1.3]) b(building, o.x + s * 1.6, y, top + 0.5, 1.5, 0.05, 0.05, shade(th.tableTop, 0.5));
      block(o.x + s * 1.6, top + 0.32, 1.6, 0.4);
      officeTags.push({ ...wingTag(o, colour), index: o.index });
    }

    /* The HR office: a desk whose computer opens HR, and the filing. */
    {
      const hr = plan.hr;
      const s = hr.side;
      const colour = th.rooms[0];
      const top = wingRoom(hr, colour, "hr", { ownerId: null, label: "HR desk", kind: "hr" });
      // A tray of forms and a mug on the desk.
      b(building, hr.x - s * 0.15, 0.94, hr.z - 0.75, 0.42, 0.06, 0.34, "#ffecc4");
      b(building, hr.x - s * 0.15, 0.98, hr.z - 0.75, 0.38, 0.02, 0.3, "#ffffff");
      mug(hr.x - s * 0.1, 0.91, hr.z + 0.75, th.sill);
      for (const seat of plan.seats.filter((st) => st.areaId === "hr")) chair(seat, colour);
      // Filing cabinets against the back wall, drawers picked out.
      for (const dx of [1.15, 1.85]) {
        b(building, hr.x + s * dx, 0.65, top + 0.38, 0.62, 1.3, 0.5, shade(th.frame, 1.25));
        for (const y of [0.35, 0.75, 1.15]) b(building, hr.x + s * dx, y, top + 0.64, 0.2, 0.05, 0.04, th.trim);
      }
      block(hr.x + s * 1.5, top + 0.38, 1.4, 0.5);
      plant(hr.x + s * (hr.w / 2 - 0.55), hr.z + hr.d / 2 - 0.55, 0.75);
      const tag = wingTag(hr, colour);
      tag.el.textContent = "HR office · Leave";
      fixedTags.push(tag);
    }

    /* The lounge. */
    const L = plan.lounge;
    rug(L.x, L.z + 0.03, L.w - 0.02, L.d - 0.1, th.lounge);
    sofa(L.x + LOUNGE_LAYOUT.sofaA.x, L.z + LOUNGE_LAYOUT.sofaA.z, LOUNGE_LAYOUT.sofaA.angle);
    sofa(L.x + LOUNGE_LAYOUT.sofaB.x, L.z + LOUNGE_LAYOUT.sofaB.z, LOUNGE_LAYOUT.sofaB.angle);
    const ct = { x: L.x + LOUNGE_LAYOUT.coffeeTable.x, z: L.z + LOUNGE_LAYOUT.coffeeTable.z };
    cy(building, ct.x, 0.29, ct.z, 0.74, 0.48, th.tableTop);
    cy(building, ct.x, 0.57, ct.z, 1.79, 0.13, th.sill);
    block(ct.x, ct.z, 1.68, 1.68);
    mug(ct.x - 0.25, 0.64, ct.z - 0.18, th.cushion);
    b(building, ct.x + 0.33, 0.67, ct.z + 0.15, 0.49, 0.07, 0.54, th.leaves[0]).rotation.y = 0.23;
    const bar = { x: L.x + LOUNGE_LAYOUT.bar.x, z: L.z + LOUNGE_LAYOUT.bar.z };
    table(bar.x, bar.z, LOUNGE_LAYOUT.bar.w, LOUNGE_LAYOUT.bar.d);
    b(building, bar.x + 0.42, 1.15, bar.z + 0.05, 0.57, 0.51, 0.54, th.frame);
    b(building, bar.x + 0.42, 1.27, bar.z - 0.25, 0.27, 0.14, 0.11, shade(th.trim, 0.8));
    mug(bar.x - 0.71, 0.91, bar.z - 0.04, th.cushion);
    mug(bar.x - 0.42, 0.91, bar.z - 0.04, th.sill);
    for (const seat of plan.seats.filter((st) => st.kind === "lounge")) slots.set(seat.id, { seat, g: null, occupiedBy: null });

    for (const [x, z, size] of plan.plants) plant(x, z, size);
  }

  /** The brand sign: logo and/or name on the accent, or the Orbit mark when there is neither. */
  function paintSign(c: CanvasRenderingContext2D, look: SceneLook, logo: HTMLImageElement | null) {
    const W = 760;
    const H = 340;
    c.clearRect(0, 0, W, H);
    c.fillStyle = shade(look.accent, 0.7);
    c.fillRect(0, 0, W, H);
    const ink = inkOn(shade(look.accent, 0.7));
    const name = look.showName ? look.businessName || "OrbitOS" : "";
    let textX = W / 2;
    c.textAlign = "center";
    if (logo && logo.width && logo.height) {
      const maxH = 230;
      const maxW = name ? 280 : 620;
      const scale = Math.min(maxH / logo.height, maxW / logo.width);
      const lw = logo.width * scale;
      const lh = logo.height * scale;
      const lx = name ? 40 : (W - lw) / 2;
      c.drawImage(logo, lx, (H - lh) / 2, lw, lh);
      if (name) {
        textX = lx + lw + 30;
        c.textAlign = "left";
      }
    } else {
      // The Orbit mark: a ring and its orbit.
      c.strokeStyle = ink;
      c.globalAlpha = 0.85;
      c.lineWidth = 10;
      const cx = name ? 112 : W / 2;
      for (const a of [58, 23]) {
        c.beginPath();
        c.ellipse(cx, H / 2, a === 58 ? 58 : 99, a, -0.6, 0, 7);
        c.stroke();
      }
      c.globalAlpha = 1;
      if (name) {
        textX = 230;
        c.textAlign = "left";
      }
    }
    if (name) {
      const room = c.textAlign === "left" ? W - textX - 30 : W - 60;
      c.fillStyle = ink;
      c.textBaseline = "middle";
      // One line as large as fits; a long name goes onto two lines before it gets small.
      const fits = (text: string, size: number) => {
        c.font = `bold ${size}px Arial`;
        return c.measureText(text).width <= room;
      };
      let size = 120;
      while (size > 64 && !fits(name, size)) size -= 4;
      const words = name.split(/\s+/);
      if (!fits(name, size) && words.length > 1) {
        // The split that keeps the two lines most even.
        let lines = [name, ""];
        let worst = Infinity;
        for (let i = 1; i < words.length; i++) {
          const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
          c.font = "bold 100px Arial";
          const longest = Math.max(...pair.map((l) => c.measureText(l).width));
          if (longest < worst) {
            worst = longest;
            lines = pair;
          }
        }
        size = 110;
        while (size > 30 && !lines.every((l) => fits(l, size))) size -= 4;
        c.font = `bold ${size}px Arial`;
        c.fillText(lines[0], textX, H / 2 - size * 0.55);
        c.fillText(lines[1], textX, H / 2 + size * 0.6);
      } else {
        while (size > 30 && !fits(name, size)) size -= 4;
        c.font = `bold ${size}px Arial`;
        c.fillText(name, textX, H / 2 + 6);
      }
    }
  }

  /* ---------- people ---------- */

  const actors = new Map<string, Actor>();
  let me: Actor | null = null;
  let viewerName = "You";
  let viewerLook: AvatarLook | null = null;

  /** A skirt's or gown's flare: narrower at the waist than the hem. */
  const flare = new T.CylinderGeometry(0.42, 0.5, 1, 24);

  /** A figure, dressed in their outfit (`lib/office/outfits`). */
  function avatar(look: AvatarLook) {
    const fit = outfitById(look.outfit);
    const geos: T.BufferGeometry[] = [];
    const torus = (r: number, t: number, arc?: number) => {
      const g = new T.TorusGeometry(r, t, 8, 20, arc);
      geos.push(g);
      return g;
    };
    const ring = (p: T.Object3D, y: number, z: number, r: number, t: number, c: string) => {
      const m = mesh(p, 0, y, z, 1, 1, 1, c, torus(r, t));
      m.rotation.x = pi / 2;
      return m;
    };
    const band = (p: T.Object3D, y: number, w: number, h: number, d: number, c: string) => mesh(p, 0, y, 0, w, h, d, c, cylinder);

    const g = group(scene, 0, 0.04, 0);
    const body = group(g);
    const head = group(body, 0, 1.42, 0);
    const legs: T.Group[] = [];
    const knees: T.Group[] = [];
    const arms: T.Group[] = [];
    shadow(g, 0, 0, 0.97, 0.72);
    const dark = "#333147";
    const torso = fit.bare ? look.skin : fit.top;
    const sleeves = fit.bare ? look.skin : fit.sleeves ?? fit.top;
    const legColour = fit.cut === "trousers" ? fit.bottom : look.skin;

    for (const i of [-1, 1]) {
      const leg = group(body, i * 0.157, 0.61, 0);
      const knee = group(leg, 0, -0.265, 0);
      legs.push(leg);
      knees.push(knee);
      cy(leg, 0, -0.132, 0, 0.259, 0.27, legColour);
      cy(knee, 0, -0.13, 0, 0.222, 0.29, legColour);
      s(knee, 0, -0.24, 0.058, 0.285, 0.213, 0.402, fit.shoes);
      const arm = group(body, i * 0.357, 1, 0);
      arms.push(arm);
      arm.rotation.z = 0.14 * i;
      cy(arm, 0, -0.15, 0, 0.21, 0.34, sleeves);
      s(arm, 0, 0, 0, 0.21, 0.2, 0.21, fit.bare ? look.skin : fit.top);
      s(arm, 0, -0.39, 0, 0.21, 0.256, 0.215, look.skin);
      if (fit.trim) cy(arm, 0, -0.3, 0, 0.228, 0.05, fit.trim);
      if (fit.cuffs) {
        cy(arm, 0, -0.33, 0, 0.235, 0.07, fit.cuffs[0]);
        cy(arm, 0, -0.33, 0, 0.24, 0.025, fit.cuffs[1]);
      }
      s(head, i * 0.413, -0.025, 0, 0.19, 0.23, 0.18, look.skin);
      s(head, i * 0.158, -0.025, 0.385, 0.077, 0.113, 0.05, "#25182a");
      s(head, i * 0.154, -0.002, 0.409, 0.022, 0.026, 0.017, "#ffffff");
      if (look.glasses) {
        mesh(head, i * 0.16, -0.023, 0.409, 1, 1, 1, dark, torus(0.126, 0.018));
        b(head, 0, -0.013, 0.41, 0.079, 0.022, 0.022, dark);
      }
    }

    /* The body, and what shows on it. */
    s(body, 0, 0.822, 0, 0.699, 0.794, 0.53, torso);
    cy(body, 0, 0.762, 0, 0.648, 0.41, torso);
    if (fit.inner) s(body, 0, 0.88, 0.2, 0.2, 0.5, 0.15, fit.inner);
    if (fit.tie) b(body, 0, 0.84, 0.272, 0.07, 0.34, 0.03, fit.tie);
    if (fit.stripes) for (const y of [0.66, 0.76, 0.86, 0.96]) band(body, y, 0.7, 0.035, 0.55, fit.stripes);
    if (fit.trim) band(body, 0.585, 0.665, 0.05, 0.665, fit.trim);
    if (fit.belt) band(body, 0.6, 0.665, 0.06, 0.665, fit.belt);
    if (fit.logo) s(body, 0, 0.9, 0.268, 0.13, 0.13, 0.03, fit.logo);
    if (fit.beadBelt) {
      band(body, 0.62, 0.668, 0.085, 0.668, fit.beadBelt[0]);
      band(body, 0.62, 0.675, 0.03, 0.675, fit.beadBelt[1]);
    }
    if (fit.beads) {
      ring(body, 1.13, 0.02, 0.25, 0.06, fit.beads[0]);
      ring(body, 1.07, 0.03, 0.3, 0.045, fit.beads[1]);
      for (let k = -2; k <= 2; k++) s(body, k * 0.09, 1.02 - Math.abs(k) * 0.02, 0.27 - Math.abs(k) * 0.02, 0.07, 0.09, 0.05, fit.beads[k % 2 ? 0 : 1]);
    }
    if (fit.scarf) {
      ring(body, 1.16, 0.02, 0.2, 0.05, fit.scarf);
      s(body, 0.05, 1.06, 0.25, 0.12, 0.17, 0.08, fit.scarf);
    }
    if (fit.shoulders) {
      ring(body, 1.13, -0.02, 0.34, 0.075, fit.shoulders);
      for (const i of [-1, 1]) s(body, i * 0.07, 0.99, 0.27, 0.1, 0.22, 0.08, fit.shoulders).rotation.z = i * 0.3;
    }

    /* Below the waist. */
    if (fit.cut === "skirt") mesh(body, 0, 0.5, 0, 0.84, 0.3, 0.74, fit.bottom, flare);
    if (fit.cut === "midi") mesh(body, 0, 0.42, 0, 0.9, 0.45, 0.8, fit.bottom, flare);
    if (fit.cut === "gown") mesh(body, 0, 0.33, 0, 1, 0.63, 0.9, fit.bottom, flare);

    /* The head and hair. */
    s(head, 0, 0, 0, 0.92, 0.93, 0.844, look.skin);
    mesh(head, 0, -0.1, 0.394, 1, 1, 1, "#592d2c", torus(0.082, 0.013, 1.9)).rotation.z = -2.52;
    s(head, 0, 0.208, -0.089, 0.99, 0.69, 0.91, look.hair);
    const hatted = fit.hat?.kind === "isicholo" || fit.hat?.kind === "beanie";
    if (!hatted) {
      if (look.style === 1) for (let i = -1; i <= 1; i++) s(head, i * 0.233, 0.34 - i * 0.046, 0.212, 0.456, 0.366, 0.41, look.hair).rotation.z = 0.45;
      if (look.style === 2)
        for (let i = 0; i < 12; i++) s(head, 0.403 * Math.sin(i * 2.4), 0.297 + (i % 3) * 0.08, 0.329 * Math.cos(i * 2.4), 0.427, 0.432, 0.42, look.hair);
    }
    if (look.style === 3) {
      if (!hatted) s(head, 0, 0.623, -0.16, 0.534, 0.502, 0.511, look.hair);
      for (const i of [-1, 1]) s(head, i * 0.39, 0.007, -0.09, 0.225, 0.89, 0.53, look.hair);
    }

    /* Hats. */
    const hat = fit.hat;
    if (hat?.kind === "isicholo") {
      const crown = mesh(head, 0, 0.62, -0.06, 1.5, 0.3, 1.5, hat.colour, flare);
      crown.rotation.x = pi;
      cy(head, 0, 0.78, -0.06, 1.48, 0.03, shade(hat.colour, 1.15));
      if (hat.band) cy(head, 0, 0.53, -0.06, 0.98, 0.08, hat.band);
    }
    if (hat?.kind === "beanie") {
      s(head, 0, 0.25, -0.07, 1.03, 0.76, 0.96, hat.colour);
      cy(head, 0, 0.17, -0.06, 1.0, 0.13, shade(hat.colour, 1.1));
    }
    if (hat?.kind === "fur") ring(head, 0.22, -0.04, 0.47, 0.1, hat.colour);
    if (hat?.kind === "headband") mesh(head, 0, 0.12, 0.06, 1, 1, 1, hat.colour, torus(0.48, 0.035, pi));

    return { g, body, head, legs, knees, arms, geos };
  }

  function makeLabel(id: string, mine: boolean) {
    const el = document.createElement("button");
    el.type = "button";
    el.className =
      "pointer-events-auto absolute flex -translate-x-1/2 -translate-y-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/15 transition-colors";
    el.style.background = mine ? "rgb(129 86 248)" : "rgba(27,25,44,0.9)";
    el.onclick = () => callbacks.onSelectPerson(id);
    labelLayer.append(el);
    return el;
  }

  function setLabel(a: Actor, name: string, mine: boolean) {
    a.name = name;
    const dot = mine ? "" : `<i class="h-2 w-2 rounded-full ${presenceTone(a.presence)}" title="${presenceLabel(a.presence)}"></i>`;
    // First names only: a floor of full names overlaps. The full name is on hover and for screen readers.
    const first = mine ? "You" : name.split(" ")[0] || name;
    const safe = first.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    const glyph = a.emote ? `<span class="text-[14px] leading-none" aria-hidden="true">${emoteOf(a.emote.id)?.glyph ?? ""}</span>` : "";
    const html = `${dot}${safe}${glyph}`;
    if (a.label.innerHTML !== html) a.label.innerHTML = html;
    a.label.title = name;
    a.label.setAttribute("aria-label", mine ? "Your avatar" : `${name}, ${presenceLabel(a.presence)}`);
  }

  function ensureActor(id: string, look: AvatarLook, presence: Presence): Actor {
    const key = lookKey(look);
    const existing = actors.get(id);
    if (existing && existing.lookKey === key) {
      existing.presence = presence;
      return existing;
    }
    const position = existing?.g.position.clone();
    const rotation = existing?.g.rotation.y ?? 0;
    const label = existing?.label ?? makeLabel(id, id === viewerId);
    if (existing) removeActor(existing, false);
    const parts = avatar(look);
    const actor: Actor = {
      id,
      ...parts,
      lookKey: key,
      seatId: existing?.seatId ?? null,
      wave: 0,
      label,
      presence,
      disposables: parts.geos,
      name: existing?.name ?? "",
      route: existing?.route ?? [],
      goal: existing?.goal ?? null,
      moving: false,
      pose: existing?.pose ?? 0,
      emote: existing?.emote ?? null,
      emoteN: existing?.emoteN ?? -1,
    };
    if (position) actor.g.position.copy(position);
    actor.g.rotation.y = rotation;
    actors.set(id, actor);
    if (id === viewerId) me = actor;
    return actor;
  }

  function removeActor(a: Actor, withLabel = true) {
    scene.remove(a.g);
    a.disposables.forEach((g) => g.dispose());
    if (withLabel) a.label.remove();
    actors.delete(a.id);
  }

  function place(a: Actor, x: number, z: number, angle: number, seatId: string | null) {
    const lift = seatId ? slots.get(seatId)?.seat.lift ?? 0 : 0;
    a.g.position.set(x, 0.04 + lift, z);
    a.g.rotation.y = angle;
    a.seatId = seatId;
  }

  /* ---------- everyone else: walking to where they say they are ---------- */

  let spots = new Map<string, OfficeSpot>();
  let lastPeople = new Map<string, ScenePerson>();

  /** Put someone straight there: in the chair, or standing on the spot. */
  function arriveAt(a: Actor, goal: NonNullable<Actor["goal"]>) {
    const slot = goal.seatId ? slots.get(goal.seatId) : null;
    if (slot && (!slot.occupiedBy || slot.occupiedBy === a.id)) place(a, slot.seat.x, slot.seat.z, slot.seat.angle, goal.seatId);
    else {
      a.seatId = null;
      a.g.position.y = 0.04;
      if (free(goal.x, goal.z) || !free(a.g.position.x, a.g.position.z)) a.g.position.set(goal.x, 0.04, goal.z);
      a.g.rotation.y = goal.angle;
    }
  }

  /** Send someone towards a spot: on foot when they can get there, straight there when they are new or can't. */
  function headTo(a: Actor, x: number, z: number, angle: number, seatId: string | null, instant: boolean) {
    const g = a.goal;
    if (!instant && g && g.seatId === seatId && Math.abs(g.x - x) < 0.04 && Math.abs(g.z - z) < 0.04) {
      g.angle = angle;
      if (!a.route.length && !a.seatId) a.g.rotation.y = angle;
      return;
    }
    const goal = { x, z, angle, seatId };
    a.goal = goal;
    if (instant) {
      a.route = [];
      arriveAt(a, goal);
      a.pose = a.seatId ? 1 : 0;
      return;
    }
    if (seatId && a.seatId === seatId) return;
    // Out of the chair first, to where they'd have pulled it out from.
    if (a.seatId) {
      const was = slots.get(a.seatId);
      const p = was ? approachSeat(was.seat) : null;
      a.seatId = null;
      if (p) a.g.position.set(p[0], 0.04, p[1]);
      else a.g.position.y = 0.04;
    }
    const slot = seatId ? slots.get(seatId) : null;
    const to = slot ? approachSeat(slot.seat) ?? [slot.seat.x, slot.seat.z] : [x, z];
    const r = route(a.g.position, to[0], to[1], 0.04);
    if (r.distance > 0.6 && !slot) {
      // Nowhere to walk from (hemmed in) or no way through: appear there rather than stop short.
      a.route = [];
      arriveAt(a, goal);
      return;
    }
    a.route = r.path;
    if (!a.route.length) arriveAt(a, goal);
  }

  function playEmote(a: Actor, id: EmoteId) {
    const e = emoteOf(id);
    if (!e) return;
    const now = performance.now();
    a.emote = { id, start: now, until: now + e.ms };
    setLabel(a, a.name, a === me);
  }

  /** Everyone but you, where their spot says (if fresh) or where the plan puts them. */
  function placeOthers(plan: WorldPlan, people: Map<string, ScenePerson>) {
    for (const slot of slots.values()) if (slot.occupiedBy !== viewerId) slot.occupiedBy = null;
    const now = Date.now();
    const placedIds = new Set<string>();
    for (const p of plan.placements) {
      if (p.personId === viewerId) continue;
      const person = people.get(p.personId);
      if (!person) continue;
      placedIds.add(p.personId);
      const isNew = !actors.has(p.personId);
      const actor = ensureActor(p.personId, person.look, person.presence);
      const spot = spots.get(p.personId);
      const live = spot && isFresh(spot, now) ? spot : null;
      if (live) {
        const seat = live.seat && slots.has(live.seat) && slots.get(live.seat)!.occupiedBy !== viewerId ? live.seat : null;
        headTo(actor, live.x, live.z, live.a, seat, isNew);
        if (live.emoteN !== actor.emoteN) {
          // The first sight of someone's spot only notes their last emote; a new one plays.
          if (actor.emoteN !== -1 && live.emote) playEmote(actor, live.emote);
          actor.emoteN = live.emoteN;
        }
      } else headTo(actor, p.x, p.z, p.angle, p.seatId, isNew);
      const held = actor.goal?.seatId ? slots.get(actor.goal.seatId) : null;
      if (held && !held.occupiedBy) held.occupiedBy = p.personId;
      setLabel(actor, person.name, false);
    }
    for (const actor of [...actors.values()]) if (actor.id !== viewerId && !placedIds.has(actor.id)) removeActor(actor);
  }

  /** Someone else's step along their route, this frame. */
  function stepOther(a: Actor, elapsed: number) {
    if (!a.route.length) {
      a.moving = false;
      return;
    }
    const p = a.g.position;
    // A long way behind (a slow tab, a long walk): hurry, so they don't lag far behind where they are.
    let travel = Math.min(0.66, elapsed) * 5.1 * (a.route.length > 30 ? 2.2 : 1);
    while (travel > 0 && a.route.length) {
      const v = a.route[0].clone().sub(p);
      const d = v.length();
      if (d > 0.001) a.g.rotation.y = Math.atan2(v.x, v.z);
      if (d <= travel) p.copy(a.route.shift()!);
      else p.addScaledVector(v.normalize(), travel);
      travel -= d;
    }
    a.moving = true;
    if (!a.route.length && a.goal) arriveAt(a, a.goal);
  }

  /** The emote's pose, over the standing or walking one. */
  function poseEmote(a: Actor, t: number) {
    a.body.rotation.x = 0;
    a.head.rotation.x = 0;
    const e = a.emote;
    if (!e) return;
    if (t >= e.until) {
      a.emote = null;
      setLabel(a, a.name, a === me);
      return;
    }
    // A frame's time can trail the click that started the emote by a few ms.
    const k = Math.max(0, t - e.start);
    const ease = Math.max(0, Math.min(1, k / 220, (e.until - t) / 260));
    const L = T.MathUtils.lerp;
    const [right, left] = a.arms;
    switch (e.id) {
      case "wave":
        right.rotation.z = L(right.rotation.z, -2.43 + 0.3 * Math.sin(t * 0.022), ease);
        break;
      case "clap": {
        const c = Math.abs(Math.sin(t * 0.017));
        for (const arm of a.arms) arm.rotation.x = L(arm.rotation.x, -1.2, ease);
        right.rotation.z = L(right.rotation.z, 0.12 + 0.4 * c, ease);
        left.rotation.z = L(left.rotation.z, -(0.12 + 0.4 * c), ease);
        break;
      }
      case "cheer": {
        const s = Math.sin(t * 0.02);
        right.rotation.z = L(right.rotation.z, -2.75 + 0.22 * s, ease);
        left.rotation.z = L(left.rotation.z, 2.75 - 0.22 * s, ease);
        if (!a.seatId) a.body.position.y += ease * 0.24 * Math.abs(Math.sin(t * 0.0105));
        break;
      }
      case "bow": {
        const b = ease * Math.min(1, Math.sin(Math.min(pi, (k / (e.until - e.start)) * pi)) * 1.5);
        a.body.rotation.x = 0.42 * b;
        a.head.rotation.x = 0.3 * b;
        for (const arm of a.arms) arm.rotation.x = L(arm.rotation.x, 0.15, b);
        break;
      }
      case "indlamu": {
        /* Indlamu, the Zulu war dance: a leg kicked high, held, and stamped down
           hard, then the other; the shield held up in front, the stick raised. */
        const beat = 1050;
        const ph = (k % beat) / beat;
        const which = Math.floor(k / beat) % 2;
        const lift = ph < 0.42 ? Math.sin((ph / 0.42) * (pi / 2)) : ph < 0.58 ? 1 : ph < 0.66 ? 1 - (ph - 0.58) / 0.08 : 0;
        const stamp = ph >= 0.64 && ph < 0.86 ? Math.sin(((ph - 0.64) / 0.22) * pi) : 0;
        const kick = a.legs[which];
        const stand = a.legs[1 - which];
        kick.rotation.x = L(kick.rotation.x, -1.95 * lift, ease);
        a.knees[which].rotation.x = L(a.knees[which].rotation.x, 0.15 * lift, ease);
        stand.rotation.x = L(stand.rotation.x, 0.12 * lift, ease);
        a.knees[1 - which].rotation.x = L(a.knees[1 - which].rotation.x, 0.5 * stamp + 0.15 * lift, ease);
        a.body.rotation.x = -0.14 * lift * ease;
        a.body.position.y -= 0.13 * stamp * ease;
        // Shield arm forward and up; the stick arm rising with the kick.
        right.rotation.x = L(right.rotation.x, -1.45, ease);
        right.rotation.z = L(right.rotation.z, 0.35, ease);
        left.rotation.x = L(left.rotation.x, -0.9 - 1.5 * lift, ease);
        left.rotation.z = L(left.rotation.z, -0.25, ease);
        a.head.rotation.x = 0.12 * stamp * ease;
        break;
      }
    }
  }

  /* ---------- your figure: walking and sitting ---------- */

  let selectedSeat: string | null = null;
  let pendingSeat: string | null = null;
  let seated: string | null = null;
  let standPosition: T.Vector3 | null = null;
  let seatPose = 0;
  let path: T.Vector3[] = [];
  let arrive: (() => void) | null = null;
  let viewerAreaKey: string | null = null;
  /** True while you are where your status put you, rather than where you walked. */
  let autoPlaced = false;
  const keys: Record<string, number> = {};

  const target = group(scene);
  const ringGeo = new T.TorusGeometry(0.32, 0.047, 8, 36);
  const seatRingGeo = new T.TorusGeometry(0.54, 0.042, 8, 32);
  const mark = mesh(target, 0, 0.058, 0, 1, 1, 1, "#8954ff", ringGeo);
  mark.rotation.x = pi / 2;
  target.visible = false;
  const seatRing = group(scene);
  mesh(seatRing, 0, 0, 0, 1, 1, 1, "#a177ff", seatRingGeo).rotation.x = pi / 2;
  seatRing.visible = false;

  const emitSeats = () => callbacks.onSeatState({ selected: selectedSeat, pending: pendingSeat, seated });

  const free = (x: number, z: number) =>
    Math.abs(x) < halfW - 0.37 && Math.abs(z) < halfD - 0.37 && !blocks.some(([a, bb, c, d]) => Math.abs(x - a) < c && Math.abs(z - bb) < d);

  /** A walkable route from `origin` towards (x, z), round the furniture: as close as it can get. */
  function route(origin: T.Vector3, x: number, z: number, y = origin.y): { path: T.Vector3[]; end: [number, number]; distance: number } {
    type Node = [number, number, Node | null, number, number];
    const queue: Node[] = [[origin.x, origin.z, null, 0, 0]];
    const seen = new Set([0]);
    const neighbours = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let best = queue[0];
    let distance = Infinity;
    for (let j = 0; j < queue.length && j < 60000; j++) {
      const node = queue[j];
      const d = Math.hypot(node[0] - x, node[1] - z);
      if (d < distance) {
        best = node;
        distance = d;
      }
      if (d < 0.16) break;
      for (const [dx, dz] of neighbours) {
        const i = node[3] + dx;
        const k = node[4] + dz;
        const id = i * 1024 + k;
        const X = origin.x + i * 0.24;
        const Z = origin.z + k * 0.24;
        if (seen.has(id) || !free(X, Z)) continue;
        if (dx && dz && (!free(node[0], Z) || !free(X, node[1]))) continue;
        seen.add(id);
        queue.push([X, Z, node, i, k]);
      }
    }
    const out: T.Vector3[] = [];
    let n: Node | null = best;
    while (n && n[2]) {
      out.unshift(V(n[0], y, n[1]));
      n = n[2];
    }
    return { path: out, end: [best[0], best[1]], distance };
  }

  function walk(x: number, z: number, done?: () => void): number {
    if (!me) return Infinity;
    const r = route(me.g.position, x, z);
    path = r.path;
    target.position.set(r.end[0], 0, r.end[1]);
    arrive = done ?? null;
    target.visible = path.length > 0;
    return r.distance;
  }

  function cancelWalk() {
    path = [];
    arrive = null;
    pendingSeat = null;
    emitSeats();
  }

  function updateSeatRing(seatId: string | null) {
    const slot = seatId ? slots.get(seatId) : null;
    seatRing.visible = !!slot;
    if (slot) seatRing.position.set(slot.seat.x, 0.044, slot.seat.z);
  }

  function approachSeat(seat: WorldSeat): [number, number] | null {
    for (const direction of [0, 0.55, -0.55, 0.95, -0.95, pi / 2, -pi / 2]) {
      const angle = seat.angle + direction;
      // Behind the chair, where you'd pull it out from: the way it faces is the table.
      const p: [number, number] = [seat.x - Math.sin(angle) * 1.05, seat.z - Math.cos(angle) * 1.05];
      if (free(...p)) return p;
    }
    return null;
  }

  function sitMe(seatId: string) {
    const slot = slots.get(seatId);
    if (!me || !slot) return;
    if (!standPosition) standPosition = me.g.position.clone().setY(0.04);
    slot.occupiedBy = viewerId;
    place(me, slot.seat.x, slot.seat.z, slot.seat.angle, seatId);
    seated = seatId;
    pendingSeat = null;
    updateSeatRing(null);
    emitSeats();
  }

  function standUp() {
    if (!seated || !me) return;
    const slot = slots.get(seated);
    if (slot && slot.occupiedBy === viewerId) slot.occupiedBy = null;
    me.seatId = null;
    const back = standPosition ?? (slot ? V(slot.seat.x, 0.04, slot.seat.z + 1) : me.g.position.clone());
    me.g.position.copy(back).setY(0.04);
    if (!free(me.g.position.x, me.g.position.z) && slot) {
      const p = approachSeat(slot.seat);
      if (p) me.g.position.set(p[0], 0.04, p[1]);
    }
    seatPose = 0;
    seated = null;
    selectedSeat = null;
    standPosition = null;
    updateSeatRing(null);
    emitSeats();
  }

  function takeSeat(seatId: string, quiet = false) {
    const slot = slots.get(seatId);
    if (!slot || !me) return;
    if (slot.occupiedBy && slot.occupiedBy !== viewerId) {
      if (!quiet) callbacks.onNotice("That chair is taken.");
      return;
    }
    if (seated === seatId) return;
    if (seated) standUp();
    cancelWalk();
    const approach = approachSeat(slot.seat);
    if (!approach) {
      // Hemmed in on every side: sit straight down rather than refuse a free chair.
      standPosition = me.g.position.clone();
      sitMe(seatId);
      return;
    }
    selectedSeat = seatId;
    pendingSeat = seatId;
    updateSeatRing(seatId);
    const reach = walk(approach[0], approach[1], () => {
      if (pendingSeat !== seatId) return;
      if (slot.occupiedBy && slot.occupiedBy !== viewerId) {
        cancelWalk();
        callbacks.onNotice("Someone sat there first.");
        return;
      }
      standPosition = me!.g.position.clone();
      sitMe(seatId);
    });
    if (reach > 0.31) {
      // Out of reach from here: go straight there rather than strand you.
      path = [];
      arrive = null;
      standPosition = V(approach[0], 0.04, approach[1]);
      sitMe(seatId);
    } else emitSeats();
  }

  /* ---------- camera ---------- */

  let zoom = 1;
  const pan = V();
  let w = 1;
  let h = 1;
  /* The page's chrome: the header and title above, the dock below. The office fills what's between.
     The page marks them (`data-office-chrome="top|bottom"`) and they are measured, so a long
     workspace name or a second line under it never sits on the office; these are the least. */
  const CHROME_TOP = 84;
  const CHROME_BOTTOM = 92;
  const CHROME_SIDE = 12;
  const GAP = 14;
  function chrome(): { top: number; bottom: number } {
    const box = canvas.getBoundingClientRect();
    let top = CHROME_TOP;
    let bottom = CHROME_BOTTOM;
    for (const el of document.querySelectorAll<HTMLElement>("[data-office-chrome]")) {
      const r = el.getBoundingClientRect();
      if (!r.height) continue;
      if (el.dataset.officeChrome === "top") top = Math.max(top, r.bottom - box.top + GAP);
      else bottom = Math.max(bottom, box.bottom - r.top + GAP);
    }
    return { top, bottom };
  }
  // Straight down the middle aisle, so the mirrored office reads as mirrored.
  const VIEW = V(0, 19, 28);
  function updateCamera() {
    // Measure the whole office as the camera sees it, centred, then fit it to the space between the chrome.
    const base = V(0, 0.56, 0);
    cam.position.copy(base).add(VIEW);
    cam.lookAt(base);
    cam.updateMatrixWorld();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const x of [-halfW - 0.3, halfW + 0.3])
      for (const y of [-0.7, 3.4])
        for (const z of [-halfD - 0.3, halfD + 0.3]) {
          const v = V(x, y, z).applyMatrix4(cam.matrixWorldInverse);
          minX = Math.min(minX, v.x);
          maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y);
          maxY = Math.max(maxY, v.y);
        }
    const { top: chromeTop, bottom: chromeBottom } = chrome();
    const roomW = Math.max(120, w - CHROME_SIDE * 2);
    const roomH = Math.max(120, h - chromeTop - chromeBottom);
    const unit = Math.min(roomW / (maxX - minX), roomH / (maxY - minY)) * zoom;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const middle = chromeTop + roomH / 2;
    const focus = pan.clone().add(base);
    cam.position.copy(focus).add(VIEW);
    cam.lookAt(focus);
    const left = cx - w / 2 / unit;
    const top = cy + middle / unit;
    Object.assign(cam, { left, right: left + w / unit, top, bottom: top - h / unit });
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  function resize() {
    const box = canvas.parentElement?.getBoundingClientRect();
    w = Math.max(1, box?.width ?? window.innerWidth);
    h = Math.max(1, box?.height ?? window.innerHeight);
    render.setSize(w, h, false);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    updateCamera();
  }
  const observer = new ResizeObserver(resize);
  if (canvas.parentElement) observer.observe(canvas.parentElement);
  // The title and the dock: when either changes size, the office refits between them.
  for (const el of document.querySelectorAll("[data-office-chrome]")) observer.observe(el);
  resize();
  const zoomBy = (f: number) => {
    zoom = Math.max(0.63, Math.min(3.8, zoom * f));
    updateCamera();
  };
  const resetView = () => {
    zoom = 1;
    pan.set(0, 0, 0);
    updateCamera();
  };

  /* ---------- input ---------- */

  const ray = new T.Raycaster();
  const ground = new T.Plane(V(0, 1, 0), 0);
  let down: { x: number; y: number; at: T.Vector3; dragged: boolean } | null = null;
  const point = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
    return ray.ray.intersectPlane(ground, V()) ?? V();
  };
  const onDown = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    down = { x: e.clientX, y: e.clientY, at: point(e), dragged: false };
  };
  const onMove = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 5) return;
    down.dragged = true;
    pan.add(down.at.clone().sub(point(e)));
    pan.clamp(V(-halfW, 0, -halfD), V(halfW, 0, halfD));
    updateCamera();
  };
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    const dragged = down.dragged;
    down = null;
    if (dragged) return;
    const at = point(e);
    const bodies = [...actors.values()].map((a) => a.body);
    const chairs = [...chairLookup.keys()];
    const machines = [...computers.keys()];
    const hit = ray.intersectObjects([...bodies, ...chairs, ...machines], true)[0];
    if (hit && computers.has(hit.object)) {
      callbacks.onComputer(computers.get(hit.object)!);
      return;
    }
    if (hit) {
      let o: T.Object3D | null = hit.object;
      while (o && !chairLookup.has(o) && !bodies.includes(o as T.Group)) o = o.parent;
      if (o && chairLookup.has(o)) {
        const seatId = chairLookup.get(o)!;
        selectedSeat = seatId;
        if (!seated && !pendingSeat) updateSeatRing(seatId);
        emitSeats();
        callbacks.onSelectSeat(seatId);
        return;
      }
      const actor = [...actors.values()].find((a) => a.body === o);
      if (actor) {
        callbacks.onSelectPerson(actor.id);
        return;
      }
    }
    if (Math.abs(at.x) > halfW + 0.25 || Math.abs(at.z) > halfD + 0.25) return;
    autoPlaced = false;
    if (seated) standUp();
    cancelWalk();
    selectedSeat = null;
    updateSeatRing(null);
    emitSeats();
    walk(at.x, at.z);
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * 0.001));
  };
  const typing = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    return !!el && (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable);
  };
  const MOVE_KEYS = ["w", "a", "s", "d", "arrowleft", "arrowright", "arrowup", "arrowdown"];
  const onKeyDown = (e: KeyboardEvent) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    // A computer or a profile is open over the office: the keys are its, not your feet's.
    if (document.querySelector('[aria-modal="true"]')) return;
    const key = e.key.toLowerCase();
    if (MOVE_KEYS.includes(key)) {
      e.preventDefault();
      keys[key] = 1;
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    delete keys[e.key.toLowerCase()];
  };
  const onBlur = () => {
    for (const k of Object.keys(keys)) delete keys[k];
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", () => (down = null));
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  /* ---------- sharing where you are ---------- */

  let shared: Omit<OfficeSpot, "at"> | null = null;
  let sharedAt = 0;
  let myEmote: EmoteId | null = null;
  let myEmoteN = 0;
  function shareSpot(t: number, moving: boolean) {
    if (!me || !callbacks.onMove) return;
    const p = me.g.position;
    /* A click-to-walk shares where the walk ends, once: everyone else walks the same
       route at the same pace, so they see you go there as you do. Only walking by the
       keys, with no end in sight, shares the way along, about once a second. */
    const dest = path.length ? path[path.length - 1] : null;
    const now: Omit<OfficeSpot, "at"> = dest
      ? { x: dest.x, z: dest.z, a: 0, seat: pendingSeat ?? seated, emote: myEmote, emoteN: myEmoteN }
      : { x: p.x, z: p.z, a: me.g.rotation.y, seat: seated, emote: myEmote, emoteN: myEmoteN };
    const changed =
      !shared ||
      shared.seat !== now.seat ||
      shared.emoteN !== now.emoteN ||
      Math.hypot(shared.x - now.x, shared.z - now.z) > 0.05 ||
      Math.abs(shared.a - now.a) > 0.3;
    if (!changed) return;
    // A new seat or emote goes at once; a destination or a stop soon after; the way along, at the write rate.
    // Held back, not dropped: the next frame tries again.
    const urgent = !shared || shared.seat !== now.seat || shared.emoteN !== now.emoteN;
    const gap = dest || !moving ? 250 : SPOT_WRITE_MS;
    if (!urgent && t - sharedAt < gap) return;
    shared = now;
    sharedAt = t;
    callbacks.onMove(now);
  }

  /* ---------- the frame loop ---------- */

  let last = 0;
  let raf = 0;
  let disposed = false;
  let paused = false;
  function frame(t: number) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    // Covered by the computer: no drawing, so the windows on it get the machine to themselves.
    if (paused) {
      last = t;
      return;
    }
    if (t - last < 32) return;
    const elapsed = (t - last) / 1000;
    const dt = Math.min(0.1, elapsed);
    last = t;
    let moving = false;
    if (me) {
      const p = me.g.position;
      const dx = (keys.d || keys.arrowright || 0) - (keys.a || keys.arrowleft || 0);
      const dz = (keys.s || keys.arrowdown || 0) - (keys.w || keys.arrowup || 0);
      if (dx || dz) {
        autoPlaced = false;
        if (seated) standUp();
        if (path.length || pendingSeat) cancelWalk();
        const v = V(dx, 0, dz).normalize().applyAxisAngle(V(0, 1, 0), 0).multiplyScalar(dt * 3.6);
        if (free(p.x + v.x, p.z)) p.x += v.x;
        if (free(p.x, p.z + v.z)) p.z += v.z;
        me.g.rotation.y = Math.atan2(v.x, v.z);
        moving = true;
      } else if (path.length) {
        let travel = Math.min(0.66, elapsed) * 5.1;
        while (travel > 0 && path.length) {
          const v = path[0].clone().sub(p);
          const d = v.length();
          me.g.rotation.y = Math.atan2(v.x, v.z);
          if (d <= travel) p.copy(path.shift()!);
          else p.addScaledVector(v.normalize(), travel);
          travel -= d;
        }
        moving = true;
        if (!path.length) me.g.rotation.y = 0;
      } else if (arrive) {
        const fn = arrive;
        arrive = null;
        fn();
      }
    }
    target.visible = path.length > 0;
    if (me) shareSpot(t, moving);

    let index = 0;
    for (const actor of actors.values()) {
      const mine = actor === me;
      if (!mine) stepOther(actor, elapsed);
      const walking = mine ? moving : actor.moving;
      const step = walking && !actor.seatId ? Math.sin(t * 0.016) * 0.66 : 0;
      if (mine) seatPose = T.MathUtils.lerp(seatPose, actor.seatId ? 1 : 0, Math.min(1, dt * 10));
      else actor.pose = T.MathUtils.lerp(actor.pose, actor.seatId ? 1 : 0, Math.min(1, dt * 10));
      const pose = mine ? seatPose : actor.pose;
      actor.body.position.y = (0.018 * Math.sin(t * 0.003 + index) + Math.abs(step) * 0.08) * (1 - pose) - 0.035 * pose;
      actor.head.rotation.y = 0.115 * Math.sin(t * 0.001 + index);
      actor.legs.forEach((leg, i) => {
        leg.rotation.x = (i ? -step : step) - pose * pi * 0.48;
        actor.knees[i].rotation.x = pose * pi * 0.48;
        actor.arms[i].rotation.x = (i ? step : -step) - 0.48 * pose;
      });
      actor.arms[0].rotation.z = actor.wave > t ? -2.43 + 0.28 * Math.sin(t * 0.022) : -0.14;
      actor.arms[1].rotation.z = 0.14;
      poseEmote(actor, t);
      const at = actor.g.position.clone().add(V(0, 2.19 - 0.05 * pose, 0)).project(cam);
      actor.label.style.left = `${((at.x + 1) * w) / 2}px`;
      actor.label.style.top = `${((1 - at.y) * h) / 2}px`;
      index++;
    }
    for (const tag of [...officeTags, ...fixedTags]) {
      const at = V(tag.x, tag.y, tag.z).project(cam);
      tag.el.style.left = `${((at.x + 1) * w) / 2}px`;
      tag.el.style.top = `${((1 - at.y) * h) / 2}px`;
    }
    for (const tag of roomTags) {
      if (tag.el.classList.contains("hidden")) continue;
      const at = V(tag.x, 3.2, tag.z).project(cam);
      tag.el.style.left = `${((at.x + 1) * w) / 2}px`;
      tag.el.style.top = `${((1 - at.y) * h) / 2}px`;
    }
    render.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);

  /* ---------- the page's controls ---------- */

  let lastPlan: WorldPlan | null = null;

  function update(plan: WorldPlan, people: Map<string, ScenePerson>, look: SceneLook) {
    lastPlan = plan;
    const key = JSON.stringify([
      look.themeKey,
      look.accent,
      look.logo?.length ?? 0,
      look.logo?.slice(-40) ?? "",
      look.showName,
      look.businessName,
      plan.halfW,
      plan.halfD,
      plan.rooms.length,
      plan.cubicles.map((c) => c.rgb),
    ]);
    const rebuilt = key !== buildKey;
    if (rebuilt) {
      const mySeat = seated;
      buildOffice(plan, look);
      buildKey = key;
      updateCamera();
      // Chairs were remade; keep sitting where you were if that chair still exists.
      if (mySeat && !slots.has(mySeat)) {
        seated = null;
        if (me) me.seatId = null;
      }
      if (selectedSeat && !slots.has(selectedSeat)) selectedSeat = null;
    }

    for (const c of plan.cubicles) {
      const screen = screens.get(`desk-${c.index}`);
      if (screen) screen.material = c.lit ? screenOn : screenOff;
    }
    for (const o of plan.offices) {
      const screen = screens.get(`office-${o.index}`);
      if (screen) screen.material = o.lit ? screenOn : screenOff;
    }
    // HR is always open.
    const hrScreen = screens.get("hr");
    if (hrScreen) hrScreen.material = screenOn;

    for (const slot of slots.values()) slot.occupiedBy = null;
    if (rebuilt) for (const a of actors.values()) if (a !== me) a.goal = null;
    lastPeople = people;
    placeOthers(plan, people);

    /* You. Where the plan puts you decides where you start, and moves you
       when it changes room — a call starting takes you to its table. */
    const mine = people.get(viewerId);
    viewerName = mine?.name ?? viewerName;
    const look_ = viewerLook ?? mine?.look;
    if (!look_) return;
    const firstTime = !me;
    ensureActor(viewerId, look_, mine?.presence ?? "available");
    setLabel(me!, viewerName, true);
    const planned = plan.placements.find((p) => p.personId === viewerId) ?? null;
    const fallbackDesk = plan.cubicles.find((c) => c.ownerId === viewerId);
    const areaKey = planned ? `${planned.area}:${planned.areaId}` : "none";

    if (seated) {
      const slot = slots.get(seated);
      if (!slot || (slot.occupiedBy && slot.occupiedBy !== viewerId)) standUp();
      else slot.occupiedBy = viewerId;
    }

    if (firstTime) {
      // Start where your status puts you: in your chair, or on your spot.
      if (planned?.seatId && slots.has(planned.seatId)) {
        const approach = approachSeat(slots.get(planned.seatId)!.seat);
        standPosition = approach ? V(approach[0], 0.04, approach[1]) : null;
        sitMe(planned.seatId);
      } else {
        const at = planned ?? (fallbackDesk ? { x: fallbackDesk.x, z: fallbackDesk.z + 2.1 } : { x: 0, z: -halfD + 7.2 });
        me!.g.position.set(at.x, 0.04, at.z);
        if (!free(at.x, at.z)) me!.g.position.set(0, 0.04, -halfD + 7.2);
      }
      autoPlaced = true;
    } else if (areaKey !== viewerAreaKey && planned && (planned.area !== "desk" || autoPlaced)) {
      // Your status moved you: a call takes you to its table, a break to the
      // lounge, and when it ends you go back to your desk — unless you'd
      // wandered off somewhere yourself in the meantime.
      if (planned.seatId) takeSeat(planned.seatId, true);
      else {
        if (seated) standUp();
        cancelWalk();
        walk(planned.x, planned.z);
      }
      autoPlaced = true;
    } else if (rebuilt && !seated && me && !free(me.g.position.x, me.g.position.z)) {
      // The office changed shape under your feet: step out into the aisle.
      me.g.position.set(0, 0.04, -halfD + 7.2);
    }
    viewerAreaKey = areaKey;

    /* Who is meeting in each room. */
    /* Whose office is whose. */
    for (const tag of officeTags) {
      const office = plan.offices[tag.index];
      const owner = office?.ownerId ? people.get(office.ownerId) : null;
      tag.el.textContent = owner ? `${owner.name.split(" ")[0]}'s office` : "Director's office · free";
    }

    plan.rooms.forEach((room, i) => {
      const tag = roomTags[i];
      if (!tag) return;
      const names = room.occupantIds.map((id) => people.get(id)?.name.split(" ")[0]).filter(Boolean) as string[];
      if (names.length === 0) {
        tag.el.classList.add("hidden");
        return;
      }
      tag.el.classList.remove("hidden");
      tag.el.textContent = `${room.name} · In a call · ${names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`}`;
    });
    emitSeats();
  }

  return {
    update,
    setViewerLook(look) {
      viewerLook = look;
      if (lastPlan && me) {
        ensureActor(viewerId, look, me.presence);
        setLabel(me, viewerName, true);
        if (seated) {
          const slot = slots.get(seated);
          if (slot) place(me, slot.seat.x, slot.seat.z, slot.seat.angle, seated);
        }
      }
    },
    zoomBy,
    resetView,
    selectSeat(seatId) {
      selectedSeat = seatId;
      if (!seated && !pendingSeat) updateSeatRing(seatId);
      emitSeats();
    },
    takeSeat: (id) => {
      autoPlaced = false;
      takeSeat(id);
    },
    standUp,
    cancelWalk,
    walkToPerson(id) {
      const other = actors.get(id);
      if (!other || !me) return;
      autoPlaced = false;
      if (seated) standUp();
      cancelWalk();
      const p = other.g.position;
      walk(p.x, p.z + 0.9, () => {
        if (!me) return;
        me.g.rotation.y = Math.atan2(p.x - me.g.position.x, p.z - me.g.position.z);
        me.wave = performance.now() + 1800;
        other.wave = me.wave + 450;
      });
    },
    walkTo(x, z) {
      autoPlaced = false;
      if (seated) standUp();
      cancelWalk();
      walk(x, z);
    },
    focusOn(x, z, close = 2) {
      pan.set(x, 0, z);
      zoom = close;
      updateCamera();
    },
    setPaused(on) {
      paused = on;
    },
    seats: () => [...slots.values()].map((slot) => ({ seat: slot.seat, occupiedBy: slot.occupiedBy })),
    setSpots(next) {
      spots = next;
      if (lastPlan) placeOthers(lastPlan, lastPeople);
    },
    emote(id) {
      if (!me) return;
      // Clapping and waving can be done sitting; the rest need you on your feet.
      if (seated && id !== "wave" && id !== "clap") standUp();
      myEmote = id;
      myEmoteN = Math.floor(Date.now() / 1000);
      playEmote(me, id);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      for (const a of [...actors.values()]) removeActor(a);
      disposeBuilding();
      [cube, ball, cylinder, flare, ringGeo, seatRingGeo].forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      shade_.dispose();
      render.dispose();
    },
  };
}
