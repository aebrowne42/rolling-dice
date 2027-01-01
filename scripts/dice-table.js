// Builds the 3D dice, spreads them over the mat and throws them.
// The menu (dice-menu.js) tells it what to do with lay() and roll().
import { Script, audio, random } from 'spritez';
import * as THREE from 'three';

// ---------- The shapes ----------
// Each die is a list of corners, plus the directions its sides face. The rest is worked out from that.

const GOLD = (1 + Math.sqrt(5)) / 2; // the golden ratio, hidden in 12 and 20 sided dice
const cube = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])));
const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
const ring = (a, b) => [-1, 1].flatMap((s) => [-1, 1].flatMap((t) => [[0, s * a, t * b], [t * b, 0, s * a], [s * a, t * b, 0]]));
const pyramid = cube.filter(([x, y, z]) => x * y * z > 0); // every other corner of a cube
const twelve = [...cube, ...ring(GOLD, 1 / GOLD)];
const twenty = ring(1, GOLD);

// The 10 sided die: two points, and a zigzag belt of 10 corners between them.
const ZIGZAG = 0.10557; // exactly this height keeps the sides flat
const belt = [...Array(10).keys()].map((i) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? -1 : 1]);
const ten = [[0, 1, 0], [0, -1, 0], ...belt.map(([x, z, up]) => [x, up * ZIGZAG, z])];
const tenSides = belt.map(([x, z, up]) => [x * (1 + ZIGZAG), -up, z * (1 + ZIGZAG)]);

const SHAPES = {
  4: { corners: pyramid, sides: pyramid.map((p) => p.map((n) => -n)), size: 0.95 },
  6: { corners: cube, sides: axes, size: 0.87 },
  8: { corners: axes, sides: cube, size: 0.9 },
  10: { corners: ten, sides: tenSides, size: 0.9 },
  12: { corners: twelve, sides: twenty, size: 0.87 },
  20: { corners: twenty, sides: twelve, size: 0.92 },
};

// Where the dots of a 6 sided die go.
const DOTS = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, 1], [-1, 1], [1, -1]],
  5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]],
  6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]],
};

// How well one color can be seen on another: 1 is not at all, 21 is black on white. From 3 on, big numbers are easy to read.
export function contrast(one, other) {
  const light = [one, other].map((color) => {
    const { r, g, b } = new THREE.Color(color);
    return r * 0.2126 + g * 0.7152 + b * 0.0722 + 0.05; // eyes see green best and blue worst
  });
  return Math.max(...light) / Math.min(...light);
}

const DARK = '#2a1a08', LIGHT = '#fff6e0'; // for numbers that would be hard to read otherwise

// Fonts differ a lot in size. This measures one, so that its numbers get as tall as those of the others, and not too wide for a die.
function fitFont(pen, font) {
  const css = (size) => `${font === 'Arial' ? 'bold ' : ''}${size}px "${font}", Arial, sans-serif`;
  pen.font = css(100);
  const { actualBoundingBoxAscent: above, actualBoundingBoxDescent: below } = pen.measureText('0123456789');
  const size = Math.min(72 / (above + below), 125 / pen.measureText('20').width);
  return { css: (height) => css(height * size), middle: (above - below) / 200 * size };
}

// Opposite sides add up to the same number, like on real dice (1 is across from 6).
function numberSides(sides) {
  const numbers = [];
  let next = 1;
  sides.forEach((side, i) => {
    if (numbers[i]) return;
    const across = sides.findIndex((other) => other.distanceTo(side.clone().negate()) < 0.01);
    const number = next % 2 ? next : sides.length + 1 - next; // mixes low and high numbers
    numbers[i] = number;
    numbers[across] = sides.length + 1 - number;
    next++;
  });
  return numbers;
}

function buildDie(count, color, ink, fontName) {
  const shape = SHAPES[count];
  const corners = shape.corners.map((c) => new THREE.Vector3(...c));
  const biggest = Math.max(...corners.map((c) => c.length()));
  corners.forEach((c) => c.multiplyScalar(shape.size / biggest));
  const sides = shape.sides.map((s) => new THREE.Vector3(...s).normalize());
  const numbers = count === 4 ? [] : numberSides(sides);

  // All sides are painted next to each other on one picture, a square of CELL pixels for each.
  const CELL = 256;
  const across = Math.ceil(Math.sqrt(count));
  const canvas = document.createElement('canvas');
  canvas.width = across * CELL;
  canvas.height = Math.ceil(count / across) * CELL;
  const pen = canvas.getContext('2d');
  pen.fillStyle = color;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.lineJoin = 'round';
  const font = fitFont(pen, fontName);
  // Numbers in nearly the same color as the dice get an outline.
  const outline = contrast(ink, color) < 3 && (contrast(LIGHT, color) > contrast(DARK, color) ? LIGHT : DARK);

  const positions = [], normals = [], uvs = [];
  const rest = {}; // for each number: how the die is turned when that number is on top

  // Remembers the turn that puts `up` on top, with `away` pointing away from the player.
  const remember = (number, up, away) => {
    const right = away.clone().cross(up);
    const turned = new THREE.Matrix4().makeBasis(right, up, away.clone().negate());
    rest[number] = new THREE.Quaternion().setFromRotationMatrix(turned).invert();
  };
  const flatten = (v, normal) => v.clone().addScaledVector(normal, -v.dot(normal)).normalize();

  sides.forEach((normal, i) => {
    // The corners of this side are the ones that stick out furthest in its direction.
    const reach = Math.max(...corners.map((c) => c.dot(normal)));
    const own = corners.filter((c) => c.dot(normal) > reach - 0.001);
    const middle = own.reduce((sum, c) => sum.add(c), new THREE.Vector3()).divideScalar(own.length);

    // Which way is up for the number on this side.
    let top = own[0].clone().sub(middle);
    if (count === 6) top = new THREE.Vector3(normal.z, normal.x, normal.y);
    if (count === 10) top = new THREE.Vector3(0, Math.sign(normal.y), 0);
    top = flatten(top, normal);
    const right = top.clone().cross(normal);

    // From a corner in 3D to a place on the picture.
    const radius = Math.max(...own.map((c) => c.distanceTo(middle)));
    const zoom = (CELL * 0.48) / radius;
    const cx = (i % across + 0.5) * CELL, cy = (Math.floor(i / across) + 0.5) * CELL;
    const flat = own
      .map((c) => ({ c, x: c.clone().sub(middle).dot(right), y: c.clone().sub(middle).dot(top) }))
      .sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x))
      .map(({ c, x, y }) => ({ c, px: cx + x * zoom, py: cy - y * zoom }));

    // The side itself, as a fan of triangles.
    for (let k = 1; k < flat.length - 1; k++) {
      for (const { c, px, py } of [flat[0], flat[k], flat[k + 1]]) {
        positions.push(c.x, c.y, c.z);
        normals.push(normal.x, normal.y, normal.z);
        uvs.push(px / canvas.width, 1 - py / canvas.height);
      }
    }

    // A light line along the edges, so the shape is easy to see. On light dice it is a dark one.
    pen.beginPath();
    flat.forEach(({ px, py }) => pen.lineTo(px, py));
    pen.closePath();
    pen.strokeStyle = contrast('#ffffff', color) < 3 ? 'rgba(0, 0, 0, 0.25)' : 'rgba(255, 255, 255, 0.35)';
    pen.lineWidth = 7;
    pen.stroke();

    pen.fillStyle = ink;
    if (outline) pen.strokeStyle = outline;
    const write = (text, x, y, height, turn = 0) => {
      pen.save();
      pen.translate(x, y);
      pen.rotate(turn);
      pen.font = font.css(height);
      pen.lineWidth = height * 0.14;
      // 6 and 9 look the same upside down, so they get a line below them.
      const line = count > 8 && (text === '6' || text === '9') && [-height * 0.27, height * 0.46, height * 0.54, height * 0.08];
      if (outline) pen.strokeText(text, 0, height * font.middle);
      if (outline && line) pen.strokeRect(...line);
      pen.fillText(text, 0, height * font.middle);
      if (line) pen.fillRect(...line);
      pen.restore();
    };

    if (count === 4) {
      // A 4 sided die has no side on top. The number at the top corner counts, so each corner has its own.
      for (const { c, px, py } of flat) {
        const x = cx + (px - cx) * 0.45, y = cy + (py - cy) * 0.45;
        write(String(corners.indexOf(c) + 1), x, y, CELL * 0.22, Math.atan2(px - cx, cy - py));
      }
      return;
    }

    const number = numbers[i];
    if (count === 6) {
      for (const [x, y] of DOTS[number]) {
        pen.beginPath();
        pen.arc(cx + x * CELL * 0.18, cy + y * CELL * 0.18, CELL * 0.065, 0, Math.PI * 2);
        if (outline) pen.stroke();
        pen.fill();
      }
    } else {
      // As big as fits: measured from the middle to the nearest edge.
      const room = Math.min(...flat.map((a, k) => {
        const b = flat[(k + 1) % flat.length];
        return Math.hypot((a.px + b.px) / 2 - cx, (a.py + b.py) / 2 - cy);
      }));
      write(String(number), cx, cy, room * 1.1);
    }
    remember(number, normal, top);
  });

  if (count === 4) {
    corners.forEach((c, i) => {
      const up = c.clone().normalize();
      remember(i + 1, up, flatten(corners[(i + 1) % 4], up));
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8; // keeps the numbers sharp when seen at an angle
  const material = new THREE.MeshStandardMaterial({ map: picture, roughness: 0.35 });
  return { geometry, material, corners, rest };
}

// ---------- The throw ----------

// Falls and hops: from, to (parts of the throw, 0 to 1) and how high. The first one starts halfway, already falling.
const HOPS = [[-0.38, 0.38, 5], [0.38, 0.62, 1.3], [0.62, 0.77, 0.45], [0.77, 0.86, 0.12]];
const UP = new THREE.Vector3(0, 1, 0);

// Notes that sound nice together in any order, so a handful of dice makes a little tune.
const NOTES = [523, 587, 659, 784, 880, 1047, 1175, 1319];
const turn = (axis, angle) => new THREE.Quaternion().setFromAxisAngle(axis, angle);

export default class DiceTable extends Script {
  static props = {
    diceColor: '#b3202a',
    numberColor: '#fff6e0',
    numberFont: 'Arial',  // or the name of a file in assets/fonts, without .woff2
    rollTime: 1.7,        // seconds
    throwDistance: 13,    // metres; long enough to start out of view
    areaWide: 12,         // the part of the mat that dice may lie on
    areaDeep: 7,
    biggestDie: 3.2,      // room for one die when there are only a few
    volume: 0.25,
  };

  shapes = {};   // dice that were built before, by number of sides
  dice = [];
  rolling = false;
  clock = 0;
  lastPop = 0;
  pickedInk = ''; // the color the player picked for the numbers, if any

  // Puts dice on the mat without rolling, highest number on top.
  lay(count, sides) {
    this.rolling = false;
    this.place(count, sides, () => sides);
    for (const die of this.dice) this.pose(die, 1);
  }

  // Throws the dice. When all of them lie still, onDone gets the list of numbers.
  roll(count, sides, onDone) {
    // The number is drawn here, every side with the same chance. The throw then ends on that number.
    this.place(count, sides, () => Math.floor(Math.random() * sides) + 1);
    this.onDone = onDone;
    this.clock = 0;
    this.lastPop = -1;
    this.rolling = true;
    for (const die of this.dice) this.pose(die, 0);
  }

  // Gives the dice another look (diceColor, pickedInk or numberFont), also the ones on the mat.
  // They stay where they are, even in the middle of a throw.
  dress(look) {
    Object.assign(this, look);
    for (const [sides, { material }] of Object.entries(this.shapes)) {
      const { map } = this.build(Number(sides)).material; // only the picture of the new die is needed
      material.map.dispose();
      material.map = map;
    }
  }

  // The color of the numbers: what the player picked, or else numberColor. When that one is hard to read on these dice it becomes dark or light.
  get ink() {
    return this.pickedInk || [this.numberColor, DARK, LIGHT].find((c) => contrast(c, this.diceColor) >= 3);
  }

  build(sides) {
    return buildDie(sides, this.diceColor, this.ink, this.numberFont);
  }

  place(count, sides, chooseNumber) {
    this.sides = sides;
    for (const die of this.dice) this.object.node.remove(die.mesh);
    const shape = (this.shapes[sides] ??= this.build(sides));

    // Try every number of columns and keep the one that leaves most room for each die, or the same room in fewer rows.
    let columns = 1, rows = count, room = 0;
    for (let c = 1; c <= count; c++) {
      const down = Math.ceil(count / c);
      const r = Math.min(this.areaWide / c, this.areaDeep / down, this.biggestDie);
      if (r > room + 0.001 || (r > room - 0.001 && down < rows)) { room = r; columns = c; rows = down; }
    }
    const throwAngle = random(-0.25, 0.25);

    this.dice = [...Array(count).keys()].map((i) => {
      const row = Math.floor(i / columns);
      const inRow = Math.min(columns, count - row * columns); // the last row can be shorter
      const number = chooseNumber();
      const mesh = new THREE.Mesh(shape.geometry, shape.material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.scale.setScalar(room / 2.2);
      this.object.node.add(mesh);

      const angle = throwAngle + random(-0.05, 0.05);
      const heading = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle)); // away from the player
      return {
        mesh, number, heading,
        corners: shape.corners,
        spot: new THREE.Vector3(
          (i % columns - (inRow - 1) / 2) * room + random(-0.05, 0.05) * room, 0,
          (row - (rows - 1) / 2) * room + random(-0.05, 0.05) * room),
        rest: shape.rest[number].clone().premultiply(turn(UP, random(-0.35, 0.35))),
        rollAxis: UP.clone().cross(heading),
        tumbleAxis: new THREE.Vector3(random(-1, 1), random(-1, 1), random(-1, 1)).normalize(),
        tumble: random(4, 8),
        time: this.rollTime * random(0.85, 1.15),
        hop: 0,
        note: Math.floor(random(0, 5)),
      };
    });
  }

  // Puts a die where it belongs at moment p of its throw: 0 is the start, 1 is lying still.
  pose(die, p) {
    const { mesh } = die;
    const size = mesh.scale.x;
    const left = this.throwDistance * (1 - p) ** 1.5; // metres still to go, slowing down
    mesh.quaternion.copy(die.rest)
      .premultiply(turn(die.tumbleAxis, die.tumble * (1 - p) ** 2))
      .premultiply(turn(die.rollAxis, -left / (size * 0.85))); // rolls as far as it moves

    const hop = HOPS.findIndex(([, to]) => p < to);
    let height = 0;
    if (hop >= 0) {
      const [from, to, high] = HOPS[hop];
      const s = (p - from) / (to - from);
      height = high * 4 * s * (1 - s);
    }
    if (hop !== die.hop) {
      die.hop = hop;
      if (this.rolling) this.pop(die);
    }

    // The lowest corner touches the table, however the die is turned.
    const lowest = Math.min(...die.corners.map((c) => c.clone().applyQuaternion(mesh.quaternion).y)) * size;
    mesh.position.copy(die.spot).addScaledVector(die.heading, -left);
    mesh.position.y = height - lowest;
  }

  // A die hitting the table goes "bloop", like a bubble: a soft tone that slides up. With every hop it gets softer and one note higher.
  // Not too many at once, or it becomes noise.
  pop({ hop, note }) {
    if (this.clock - this.lastPop < 0.05) return;
    this.lastPop = this.clock;
    const hops = hop < 0 ? HOPS.length : hop;
    const pitch = NOTES[note + hops - 1];
    audio.beep({ from: pitch * 0.6, to: pitch * 1.2, time: 0.13, wave: 'sine', volume: this.volume / hops });
  }

  // A little music box when all dice lie still.
  sparkle() {
    [1047, 1319, 1568, 2093].forEach((pitch, i) => this.after(i * 0.08 + 0.01, () => {
      audio.beep({ from: pitch, time: 0.45, wave: 'sine', volume: this.volume * 0.5 });
      audio.beep({ from: pitch * 3, time: 0.12, wave: 'sine', volume: this.volume * 0.1 }); // the "ting" at the start of a note
    }));
  }

  update(dt) {
    if (!this.rolling) return;
    this.clock += dt;
    for (const die of this.dice) this.pose(die, Math.min(1, this.clock / die.time));
    if (this.dice.every((die) => this.clock >= die.time)) {
      this.rolling = false;
      this.sparkle();
      this.onDone?.(this.dice.map((die) => die.number));
    }
  }
}
