# About this game

This is a 3D game made with Spritez. How scenes and scripts work: @.spritez/GUIDE.md

The person making it is new to game development. Explain what you did in plain words, keep scripts
short with a comment where something is not obvious, and prefer settings (`static props`) for numbers
they may want to tune.

## Notes about the game

A dice roller, a simulator more than a game: choose how many dice (1 to 30) and how many sides (4, 6, 8, 10, 12 or 20), then roll.

- `scripts/dice-menu.js` is the menu and the result, `scripts/dice-table.js` builds and throws the dice. Both are on the object "Dice".
- The throw does not use physics. The number is drawn first, with the same chance for every side, and the die then tumbles to land on it.
  So every roll is fair, and no die ends up leaning on another one.
- On a 4 sided die the number at the top corner counts, because it has no side on top.
- The source of Spritez itself is in `C:\spritez`.
