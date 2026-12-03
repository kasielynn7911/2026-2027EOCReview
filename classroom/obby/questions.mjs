import { groups } from '../chess/questions.mjs';
import { reviewQuestion } from '../review-deck.mjs?v=2';

export const standards = groups.map(([standard]) => standard);
const basic = [
  n => ['What is the coefficient of x in ' + (n + 2) + 'x + 27?', [n + 2, 27, n + 3, -(n + 2)], 'The coefficient is the number multiplying x.'],
  n => ['Add (' + n + 'x + 2) + (3x + 5).', [(n + 3) + 'x + 7', n + 'x + 10', (n + 3) + 'x + 3', (n * 3) + 'x + 10'], 'Add the x coefficients. Then add 2 and 5.'],
  n => ['Solve x + ' + (n + 3) + ' = ' + (2 * n + 7) + '.', [n + 4, n + 3, 2 * n + 7, 3 * n + 10], 'Subtract ' + (n + 3) + ' from both sides.'],
  n => ['Solve x + ' + (n + 4) + ' ≤ ' + (2 * n + 11) + '.', ['x ≤ ' + (n + 7), 'x ≥ ' + (n + 7), 'x ≤ ' + (n + 4), 'x ≥ ' + (2 * n + 11)], 'Subtract ' + (n + 4) + ' on both sides. The inequality direction stays the same.'],
  n => ['What are the real solutions of x² = ' + (n + 2) ** 2 + '?', ['±' + (n + 2), n + 2, -(n + 2), (n + 2) ** 2], 'Both the positive and negative square roots square to the same number.'],
  n => ['Multiply every term of ' + n + 'x + y = 5 by 2. Which equivalent equation results?', [(2 * n) + 'x + 2y = 10', (2 * n) + 'x + y = 10', n + 'x + 2y = 10', (2 * n) + 'x + 2y = 5'], 'Multiply both coefficients and the constant by 2.'],
  n => ['Two lines in a system cross at (' + (n + 1) + ', ' + (n + 6) + '). What is the solution?', ['(' + (n + 1) + ', ' + (n + 6) + ')', '(' + (n + 6) + ', ' + (n + 1) + ')', '(0, ' + (n + 6) + ')', 'No solution'], 'The intersection is the ordered pair that lies on both lines.'],
  n => ['What is the rate of change in f(x) = ' + (n + 1) + 'x + ' + (n + 8) + '?', [n + 1, n + 8, 0, -(n + 1)], 'In a linear function, the coefficient of x is the rate of change.'],
  n => ['A fitted line is ŷ = 4x + ' + (n + 6) + '. What is the predicted y-value when x = 0?', [n + 6, 4, 0, n + 10], 'When x is zero, the x term is zero and the predicted value is the intercept.']
];

export const bank = [1, 2, 3].map(tier => standards.map((standard, group) =>
  Array.from({ length: tier === 1 ? (group < 6 ? 17 : 16) : 12 }, (_, form) => {
    const [prompt, options, explanation, reasoning] = tier === 1 ?
      basic[group](form + 1) : reviewQuestion(groups, [group, tier - 2, form]);
    return { prompt, options: options.map(String), explanation, reasoning, group, standard, dok: tier };
  })
));

export function currentTier(record) {
  return record.mastered + 1;
}

export function questionFor(record) {
  const tier = currentTier(record);
  if (tier === 4) return projectFor(record.index, record.questionVariant || 0).question;
  const group = record.index % standards.length;
  const forms = bank[tier - 1][group];
  return forms[(Math.floor(record.index / standards.length)+(record.questionVariant||0)) % forms.length];
}

export function nextRecord(record, correct, group) {
  const next = { ...record, index: record.index + 1, questionVariant:0 };
  if (record.mastered === 3) return next;
  const recent = [...record.recent, { correct, group }].slice(-27);
  const strong = standards.every((_, groupIndex) =>
    recent.filter(result => result.group === groupIndex && result.correct).length >= 2);
  if (recent.length === 27 && strong && recent.filter(result => result.correct).length >= 22) {
    return { ...next, index: 0, mastered: record.mastered + 1, recent: [] };
  }
  return { ...next, recent };
}

export function projectFor(index, variant = 0) {
  const number = Math.floor(index / 3) + 1;
  const step = index % 3;
  const laborRate = 2 + number % 7;
  const length = 8 + number % 13 + variant;
  const fixed = 9 + number % 16;
  const costA = fixed + laborRate * length;
  const costB = (laborRate + 1) * length;
  const budget = Math.min(costA, costB) + 4 + variant;
  const prompts = [
    ['Route A costs ' + fixed + ' credits to start plus ' + laborRate + ' per meter. Find the cost of building ' + length + ' meters.', costA],
    ['Route B has no startup cost and costs ' + (laborRate + 1) + ' credits per meter. Find the cost of building ' + length + ' meters.', costB],
    ['Compare both routes. If you select the cheaper route for ' + length + ' meters, how many credits stay in your ' + budget + '-credit budget?', budget - Math.min(costA, costB)]
  ];
  const [prompt, answer] = prompts[step];
  return {
    number, step,
    brief: 'Plan a ' + length + '-meter skyway within ' + budget + ' credits. Route A costs ' + fixed +
      ' to start plus ' + laborRate + ' per meter. Route B costs ' + (laborRate + 1) +
      ' per meter with no startup cost. Compare both routes, then test a longer design.',
    question: {
      prompt, options: [answer, answer + 2, answer + laborRate + 3, answer + fixed + laborRate + 7].map(String),
      explanation: 'Multiply the price per meter by ' + length + ' and add any startup cost for each route. Then compare costs with the budget.',
      group: 7, standard: standards[7], dok: 2
    }
  };
}
