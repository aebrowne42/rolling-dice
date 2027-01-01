// The controls at the bottom and the result at the top.
import { Script, input, ui, save, clamp } from 'spritez';

const SIDES = [4, 6, 8, 10, 12, 20]; // the dice that dice-table.js can build

// "#ui" is the layer Spritez puts on top of the game. Naming it lets these rules win from the standard button look.
const STYLE = `<style>
  #ui .dice-menu, #ui .dice-result { color: #fff6e0; pointer-events: auto; white-space: normal; }
  #ui .dice-menu { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 14px 32px;
    padding: 14px 22px; background: rgba(20, 14, 10, 0.85); border-radius: 14px; }
  #ui .dice-menu .label { font-size: 14px; line-height: 20px; margin-bottom: 6px; }
  #ui .dice-menu .row { display: flex; align-items: center; justify-content: center; gap: 6px; }
  #ui .dice-menu input { width: 190px; height: 36px; margin: 0 4px; accent-color: #f0b93a; cursor: pointer; }
  #ui .dice-menu button { padding: 0; width: 42px; height: 36px; font-size: 16px; color: inherit; box-shadow: none;
    background: rgba(255, 246, 224, 0.14); }
  #ui .dice-menu button:hover { background: rgba(255, 246, 224, 0.28); }
  #ui .dice-menu button.on, #ui .dice-menu button.roll { background: #f0b93a; color: #2a1a08; }
  #ui .dice-menu button.roll { width: 130px; height: 54px; font-size: 21px; }
  #ui .dice-menu button.roll:hover { background: #ffd069; }
  #ui .dice-result { max-width: calc(100vw - 150px); box-sizing: border-box; } /* leaves room for the cog (dice-settings.js) */
  #ui.light-table .dice-result { padding: 8px 18px; background: rgba(20, 14, 10, 0.85); border-radius: 14px; }
  #ui .dice-result .total { font-size: 46px; line-height: 1.1; }
  #ui .dice-result .each { font-size: 17px; }
</style>`;

export default class DiceMenu extends Script {
  static props = { maxDice: 30 };

  start() {
    // Start with what was chosen last time.
    this.count = clamp(Math.round(save.get('count', 2)) || 2, 1, this.maxDice);
    this.sides = SIDES.includes(save.get('sides')) ? save.get('sides') : 6;

    this.result = ui.html('dice-result', '<div class="dice-result"></div>', { at: 'top' }).querySelector('.dice-result');
    this.menu = ui.html('dice-menu', `${STYLE}
      <div class="dice-menu">
        <div><div class="label">Number of dice: <span class="count"></span></div>
          <div class="row"><button data-step="-1" aria-label="One die less">−</button>
            <input type="range" min="1" max="${this.maxDice}" aria-label="Number of dice">
            <button data-step="1" aria-label="One die more">+</button></div></div>
        <div><div class="label">Sides on each die</div>
          <div class="row">${SIDES.map((n) => `<button data-sides="${n}">${n}</button>`).join('')}</div></div>
        <button class="roll">Roll</button>
      </div>`, { at: 'bottom' }).querySelector('.dice-menu');

    this.slider = this.menu.querySelector('input');
    this.slider.addEventListener('input', () => this.choose(Number(this.slider.value), this.sides));
    this.menu.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      const { sides, step } = button.dataset;
      if (sides) this.choose(this.count, Number(sides));
      else if (step) this.choose(clamp(this.count + Number(step), 1, this.maxDice), this.sides);
      else this.roll();
    });
  }

  choose(count, sides) {
    this.count = count;
    this.sides = sides;
    save.set('count', count);
    save.set('sides', sides);
    this.slider.value = count;
    this.menu.querySelector('.count').textContent = count;
    for (const button of this.menu.querySelectorAll('[data-sides]')) {
      button.classList.toggle('on', Number(button.dataset.sides) === sides);
    }
    this.table.lay(count, sides);
    this.show('', 'Press Roll or the space bar');
  }

  roll() {
    this.show('', 'Rolling...');
    this.table.roll(this.count, this.sides, (numbers) => {
      const total = numbers.reduce((sum, n) => sum + n, 0);
      this.show(total, numbers.length > 1 ? numbers.join(' + ') : '');
    });
  }

  show(total, each) {
    this.result.innerHTML = `<div class="total">${total}</div><div class="each">${each}</div>`;
  }

  update() {
    if (!this.table) { // the first frame: by now the other script is ready too
      this.table = this.object.getScript('dice-table');
      this.choose(this.count, this.sides);
    }
    if (input.pressed('space')) this.roll();
  }
}
