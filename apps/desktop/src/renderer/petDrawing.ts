import { Container, Graphics } from "pixi.js";
import type { ActivityId, FormId } from "./types";

export interface PetDrawing {
  root: Container;
  redraw: (form: FormId, activity: ActivityId, elapsed: number) => void;
}

const PALETTE = {
  ink: 0x1c2440,
  light: 0xf5f3ff,
  angel: 0x8ea7ff,
  angelAccent: 0xd8d2ff,
  child: 0xffc4d8,
  childAccent: 0xffe37a,
  apple: 0xe96576,
  appleAccent: 0x8bcf89,
  alert: 0xffbf69,
};

function activityOffset(activity: ActivityId, elapsed: number): { x: number; y: number; rotation: number } {
  const wave = Math.sin(elapsed * 0.004);
  switch (activity) {
    case "THINKING":
    case "WORKING":
      return { x: 0, y: wave * 3, rotation: wave * 0.025 };
    case "REVIEWING":
      return { x: 0, y: Math.abs(wave) * 2, rotation: -0.035 };
    case "WAITING_INPUT":
      return { x: 0, y: 0, rotation: wave * 0.055 };
    case "READY_UNREAD":
      return { x: 0, y: -Math.abs(wave) * 7, rotation: wave * 0.02 };
    case "BLOCKED":
      return { x: Math.sin(elapsed * 0.03) * 3, y: 2, rotation: 0 };
    case "DRAGGING":
      return { x: wave * 5, y: -Math.abs(wave) * 4, rotation: wave * 0.04 };
    default:
      return { x: 0, y: wave * 1.5, rotation: 0 };
  }
}

function drawFace(graphics: Graphics, cx: number, cy: number, expression: ActivityId): void {
  const concerned = expression === "BLOCKED";
  const waiting = expression === "WAITING_INPUT";
  graphics.circle(cx - 11, cy, 3.5).fill(PALETTE.ink);
  graphics.circle(cx + 11, cy, 3.5).fill(PALETTE.ink);
  if (concerned) {
    graphics.moveTo(cx - 8, cy + 16).quadraticCurveTo(cx, cy + 9, cx + 8, cy + 16).stroke({ color: PALETTE.ink, width: 3 });
  } else if (waiting) {
    graphics.circle(cx, cy + 12, 3).stroke({ color: PALETTE.ink, width: 2 });
  } else {
    graphics.moveTo(cx - 8, cy + 10).quadraticCurveTo(cx, cy + 17, cx + 8, cy + 10).stroke({ color: PALETTE.ink, width: 2.5 });
  }
}

function drawAngel(graphics: Graphics, activity: ActivityId, elapsed: number): void {
  const flap = Math.sin(elapsed * 0.006) * 5;
  graphics.poly([52, 128, 14, 105 - flap, 33, 158]).fill(PALETTE.angelAccent).stroke({ color: PALETTE.ink, width: 5 });
  graphics.poly([148, 128, 186, 105 - flap, 167, 158]).fill(PALETTE.angelAccent).stroke({ color: PALETTE.ink, width: 5 });
  graphics.poly([100, 78, 148, 145, 100, 198, 52, 145]).fill(PALETTE.angel).stroke({ color: PALETTE.ink, width: 6 });
  graphics.circle(100, 75, 37).fill(PALETTE.light).stroke({ color: PALETTE.ink, width: 6 });
  graphics.roundRect(71, 26, 58, 12, 6).fill(PALETTE.angelAccent).stroke({ color: PALETTE.ink, width: 4 });
  drawFace(graphics, 100, 73, activity);
}

function drawChild(graphics: Graphics, activity: ActivityId, elapsed: number): void {
  const ear = Math.sin(elapsed * 0.005) * 3;
  graphics.poly([63, 55, 42, 23 + ear, 78, 39]).fill(PALETTE.childAccent).stroke({ color: PALETTE.ink, width: 5 });
  graphics.poly([137, 55, 158, 23 - ear, 122, 39]).fill(PALETTE.childAccent).stroke({ color: PALETTE.ink, width: 5 });
  graphics.roundRect(48, 93, 104, 101, 44).fill(PALETTE.child).stroke({ color: PALETTE.ink, width: 6 });
  graphics.circle(100, 72, 48).fill(PALETTE.light).stroke({ color: PALETTE.ink, width: 6 });
  graphics.circle(58, 144, 15).fill(PALETTE.childAccent).stroke({ color: PALETTE.ink, width: 5 });
  graphics.circle(142, 144, 15).fill(PALETTE.childAccent).stroke({ color: PALETTE.ink, width: 5 });
  drawFace(graphics, 100, 71, activity);
}

function drawApple(graphics: Graphics, activity: ActivityId, elapsed: number): void {
  const sway = Math.sin(elapsed * 0.003) * 2;
  graphics.roundRect(96, 24, 10, 35, 5).fill(PALETTE.ink);
  graphics.ellipse(121 + sway, 35, 24, 12).fill(PALETTE.appleAccent).stroke({ color: PALETTE.ink, width: 4 });
  graphics.circle(76, 117, 61).fill(PALETTE.apple).stroke({ color: PALETTE.ink, width: 6 });
  graphics.circle(124, 117, 61).fill(PALETTE.apple).stroke({ color: PALETTE.ink, width: 6 });
  graphics.circle(100, 83, 42).fill(PALETTE.light).stroke({ color: PALETTE.ink, width: 6 });
  graphics.ellipse(100, 173, 52, 19).fill(PALETTE.apple).stroke({ color: PALETTE.ink, width: 6 });
  drawFace(graphics, 100, 82, activity);
}

export function createPetDrawing(): PetDrawing {
  const root = new Container();
  const graphics = new Graphics();
  root.pivot.set(100, 110);
  root.addChild(graphics);

  return {
    root,
    redraw(form, activity, elapsed) {
      const offset = activityOffset(activity, elapsed);
      graphics.clear();
      if (form === "new-covenant-angel") drawAngel(graphics, activity, elapsed);
      if (form === "child-remiel") drawChild(graphics, activity, elapsed);
      if (form === "apple-remiel") drawApple(graphics, activity, elapsed);

      root.rotation = offset.rotation;
      graphics.position.set(offset.x, offset.y);
    },
  };
}
