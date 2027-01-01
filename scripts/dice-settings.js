// The cog at the top right. It opens a panel where the player picks the colors of the dice, their numbers, the board and the table,
// and the font of the numbers. Every font in assets/fonts is in the list: to add one, put a .woff2 or .ttf file there.
// The choice is saved, so it is still there the next time the game is opened.
import { Script, input, scene, ui, save } from 'spritez';
import { contrast } from './dice-table.js';

// What can be colored, and the colors to pick from. The color from the editor always comes first, as the way back.
// "object" is the name of the object in the scene; the dice and the numbers have none, because dice-table.js paints those.
// "auto" is for numbers that turn dark or light by themselves, whatever can be read best on the dice.
const PARTS = {
  dice: { label: 'Dice', colors: ['#1f4fa8', '#1d7a4a', '#6a35a0', '#f0b93a', '#22201f', '#f4f0e6'] },
  numbers: { label: 'Numbers', colors: ['#ffffff', '#17120f', '#f0b93a', '#ff8fc4', '#7ccbff', '#8fe8b4'] },
  board: { label: 'Board', object: 'Mat', colors: ['#23456e', '#6e1f2b', '#4a2f66', '#37393d', '#b08d57', '#d9d2c0'] },
  table: { label: 'Table', object: 'Table', colors: ['#3a2418', '#a87748', '#2b3440', '#4b5a3c', '#17181b', '#cfc8ba'] },
};

// A gear made of two circles: a ring, and a dashed one around it for the teeth.
const COG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><circle cx="12" cy="12" r="5.5"/>
  <circle cx="12" cy="12" r="9" pathLength="16" stroke-dasharray="1 1"/></svg>`;

// "#ui" is the layer Spritez puts on top of the game. z-index keeps the cog in reach when the notepad lies over it.
const STYLE = `<style>
  #ui .dice-settings { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: flex-end; gap: 8px;
    color: #fff6e0; white-space: normal; text-align: left; text-shadow: none; }
  #ui .dice-settings button { padding: 0; box-shadow: none; }
  #ui .dice-settings .cog { width: 40px; height: 40px; color: inherit; background: rgba(20, 14, 10, 0.85); border-radius: 10px; }
  #ui .dice-settings .cog:hover, #ui .dice-settings .cog.on { background: #f0b93a; color: #2a1a08; }
  #ui .dice-settings .cog svg { display: block; width: 22px; margin: auto; }
  #ui .dice-settings .panel { display: grid; grid-template-columns: auto auto; gap: 8px 14px; align-items: center; padding: 14px 16px;
    background: #1c130d; border-radius: 14px; pointer-events: auto; box-sizing: border-box;
    max-height: calc(100vh - 195px); overflow: hidden auto; scrollbar-width: thin; } /* ends above the dice menu */
  #ui .dice-settings .panel[hidden] { display: none; }
  #ui .dice-settings .label { font-size: 14px; line-height: 28px; }
  #ui .dice-settings .label.high { align-self: start; }
  #ui .dice-settings .row { display: flex; gap: 7px; }
  #ui .dice-settings .row > * { box-sizing: border-box; width: 28px; height: 28px; border-radius: 50%; border: 2px solid rgba(255, 246, 224, 0.35); }
  #ui .dice-settings .row > .on { border-color: #fff6e0; outline: 2px solid #f0b93a; }
  #ui .dice-settings .fonts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  #ui .dice-settings .fonts button { height: 30px; font-size: 17px; line-height: 30px; font-weight: 400; color: inherit; background: rgba(255, 246, 224, 0.14); overflow: hidden; }
  #ui .dice-settings .fonts button:hover { background: rgba(255, 246, 224, 0.28); }
  #ui .dice-settings .fonts button.on { background: #f0b93a; color: #2a1a08; }
  #ui .dice-settings .hint { grid-column: 2; max-width: 273px; font-size: 13px; font-weight: 400; line-height: 18px; }
  #ui .dice-settings .own { position: relative; overflow: hidden; cursor: pointer;
    background: conic-gradient(#e33, #ec3, #3b4, #3bd, #43d, #d3b, #e33); }
  #ui .dice-settings .own input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
</style>`;

export default class DiceSettings extends Script {
  start() {
    this.dice = scene.find('Dice').getScript('dice-table');
    const standard = { dice: this.dice.diceColor, numbers: 'auto' };
    for (const part of ['board', 'table']) standard[part] = scene.find(PARTS[part].object).color;
    this.colors = { ...standard, ...save.get('colors', {}) };

    // Spritez has made every font file of the project known to the page, under its file name.
    const fonts = [...new Set([this.dice.numberFont, 'Arial', ...[...document.fonts].map((f) => f.family)])];
    const spaced = (name) => name.replace(/([a-z])([A-Z0-9])/g, '$1 $2'); // LuckiestGuy becomes Luckiest Guy

    const background = (c) => (c === 'auto' ? `linear-gradient(135deg, ${this.dice.numberColor} 50%, #2a1a08 50%)` : c);
    const row = ([part, { label, colors }]) => `<div class="label">${label}</div><div class="row" data-part="${part}">
      ${[standard[part], ...colors].map((c) => `<button data-color="${c}" style="background: ${background(c)}" title="${c === 'auto' ? 'Automatic' : c}"></button>`).join('')}
      <label class="own" title="Any other color"><input type="color" aria-label="${label}, any other color"></label></div>`;
    this.root = ui.html('dice-settings', `${STYLE}<div class="dice-settings">
        <button class="cog" aria-label="Settings" title="Settings">${COG}</button>
        <div class="panel" hidden>${Object.entries(PARTS).map(row).join('')}
          <div class="label high">Font</div>
          <div class="fonts">${fonts.map((f) => `<button data-font="${f}" title="${spaced(f)}" style="font-family: '${f}'${f === 'Arial' ? '; font-weight: bold' : ''}">123</button>`).join('')}</div>
          <div class="hint">6 sided dice have dots. Choose another kind of dice to see the font.</div></div>
      </div>`, { at: 'top-right' }).querySelector('.dice-settings');
    this.cog = this.root.querySelector('.cog');
    this.panel = this.root.querySelector('.panel');

    this.cog.addEventListener('click', () => this.open(this.panel.hidden));
    this.panel.addEventListener('click', (e) => {
      const { color, font } = e.target.dataset;
      if (color) this.choose(e.target.parentNode.dataset.part, color);
      if (font) {
        save.set('font', font);
        this.showFont(font);
      }
    });
    this.panel.addEventListener('input', (e) => this.choose(e.target.closest('.row').dataset.part, e.target.value));

    for (const part in PARTS) this.paint(part);
    const saved = save.get('font');
    this.showFont(fonts.includes(saved) ? saved : fonts[0]);
  }

  open(yes) {
    this.panel.hidden = !yes;
    this.cog.classList.toggle('on', yes);
  }

  choose(part, color) {
    this.colors[part] = color;
    save.set('colors', this.colors);
    this.paint(part);
  }

  // Puts a font on the dice, and marks it in the panel.
  async showFont(font) {
    this.font = font;
    for (const button of this.panel.querySelectorAll('[data-font]')) button.classList.toggle('on', button.dataset.font === font);
    await document.fonts.load(`20px "${font}"`).catch(() => {}); // a font is only read from its file when it is needed
    if (this.font === font) this.dice.dress({ numberFont: font }); // unless another one was clicked in the meantime
  }

  // Gives a part its color, and marks that color in the panel.
  paint(part) {
    const color = this.colors[part];
    if (part === 'dice') this.dice.dress({ diceColor: color });
    else if (part === 'numbers') this.dice.dress({ pickedInk: color === 'auto' ? '' : color });
    else scene.find(PARTS[part].object).color = color;

    const row = this.panel.querySelector(`[data-part="${part}"]`);
    const buttons = [...row.querySelectorAll('button')];
    const chosen = buttons.find((b) => b.dataset.color === color) ?? row.querySelector('.own');
    for (const spot of row.children) spot.classList.toggle('on', spot === chosen);
    row.querySelector('input').value = color === 'auto' ? this.dice.ink : color; // the color picker opens with this one

    // The result is light text on top of the table and the board. When one of those is light too, it gets a dark box (see dice-menu.js).
    const light = ['board', 'table'].some((p) => contrast('#fff6e0', this.colors[p]) < 3);
    document.querySelector('#ui').classList.toggle('light-table', light);
  }

  update() {
    if (input.pressed('escape')) this.open(false);
    this.panel.querySelector('.hint').hidden = this.dice.sides !== 6;
  }
}
