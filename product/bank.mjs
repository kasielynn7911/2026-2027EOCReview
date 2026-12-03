import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// The classroom banks are trusted repository files. Run each in an isolated
// window object to reuse the data without loading any live classroom scripts.
const sandbox = { window: {} };
export const banks = {};
for (const day of [1, 2, 3, 4, 5]) {
  const source = readFileSync(new URL('../tct-day' + day + '.js', import.meta.url), 'utf8');
  runInNewContext(source, sandbox, { timeout: 100 });
  banks[day] = sandbox.window.TCT_DAYS[day].map(([standard, prompt, ...choices], index) => {
    // Existing banks store the correct choice first. Rotate the displayed order.
    const shift = (day + index * 3) % choices.length;
    return { standard, prompt, choices: choices.slice(shift).concat(choices.slice(0, shift)),
      correct: (choices.length - shift) % choices.length };
  });
}

export const formats = {
  game: 'Game',
  test: 'Test',
  worksheet: 'Worksheet',
};
