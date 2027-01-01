// A notepad on top of the game. Drag the bar at the top to move it, and the corner at the bottom right to resize it.
// The text, the place and the size are saved, so they are still there the next time the game is opened.
import { Script, ui, save, clamp } from 'spritez';

const SMALLEST = { width: 150, height: 110 }; // pixels

// "#ui" is the layer Spritez puts on top of the game. z-index keeps the notepad in front of the dice menu.
const STYLE = `<style>
  #ui .notepad { position: absolute; z-index: 1; display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden;
    pointer-events: auto; white-space: normal; text-shadow: none; border-radius: 12px; background: #fff6e0;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.4); }
  #ui .notepad .bar { padding: 7px 14px; font-size: 14px; line-height: 20px; color: #fff6e0; background: #2a1d14;
    cursor: move; user-select: none; touch-action: none; }
  #ui .notepad textarea { flex: 1; min-height: 0; padding: 10px 14px; border: 0; outline: none; resize: none;
    background: none; color: #2a1a08; font-family: inherit; font-weight: 400; line-height: 1.45; }
  #ui .notepad .corner { position: absolute; right: 0; bottom: 0; width: 22px; height: 22px; cursor: nwse-resize; touch-action: none;
    background: linear-gradient(135deg, transparent 50%, #c9a25a 50%); }
</style>`;

export default class Notepad extends Script {
  // The size in pixels is only for the first time. After that the notepad keeps the size the player gave it.
  static props = { width: 240, height: 320, textSize: 16 };

  start() {
    this.pad = ui.html('notepad', `${STYLE}
      <div class="notepad">
        <div class="bar">Notes</div>
        <textarea placeholder="Write your notes here" aria-label="Notes" spellcheck="false"></textarea>
        <div class="corner"></div>
      </div>`, { at: 'screen' }).querySelector('.notepad');

    const text = this.pad.querySelector('textarea');
    text.style.fontSize = `${this.textSize}px`;
    text.value = save.get('notes', '');
    text.addEventListener('input', () => save.set('notes', text.value)); // saved with every letter, so nothing gets lost

    // The first time it is at the left, halfway up.
    this.box = save.get('notepad') ?? { x: 20, y: (innerHeight - this.height) / 2, width: this.width, height: this.height };
    this.place();
    this.onResize = () => this.place();
    addEventListener('resize', this.onResize);

    this.onDrag('.bar', (from, dx, dy) => ({ ...from, x: from.x + dx, y: from.y + dy }));
    this.onDrag('.corner', (from, dx, dy) => ({
      ...from, // not further than the edge of the window
      width: Math.min(from.width + dx, innerWidth - from.x),
      height: Math.min(from.height + dy, innerHeight - from.y),
    }));
  }

  // Lets the player drag a part of the notepad. change() works out the new box from the old one and how far the mouse went.
  onDrag(part, change) {
    const handle = this.pad.querySelector(part);
    let from = null, startX, startY;
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      handle.setPointerCapture(e.pointerId); // keeps following the mouse, also when it is faster than the notepad
      from = this.shown;
      startX = e.clientX;
      startY = e.clientY;
    });
    handle.addEventListener('pointermove', (e) => {
      if (!from) return;
      this.box = change(from, e.clientX - startX, e.clientY - startY);
      this.place();
    });
    handle.addEventListener('lostpointercapture', () => { // let go
      from = null;
      this.box = this.shown;
      save.set('notepad', this.box);
    });
  }

  // Shows the notepad where this.box says, but never outside the window. this.box itself stays as it is,
  // so the notepad goes back to its own place when a small window is made big again.
  place() {
    const width = clamp(this.box.width, SMALLEST.width, Math.max(SMALLEST.width, innerWidth));
    const height = clamp(this.box.height, SMALLEST.height, Math.max(SMALLEST.height, innerHeight));
    const x = clamp(this.box.x, 0, Math.max(0, innerWidth - width));
    const y = clamp(this.box.y, 0, Math.max(0, innerHeight - height));
    this.shown = { x, y, width, height };
    Object.assign(this.pad.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
  }

  onDestroy() {
    removeEventListener('resize', this.onResize);
  }
}
