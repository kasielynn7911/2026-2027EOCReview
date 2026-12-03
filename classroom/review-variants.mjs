// Parallel forms use different values. Each preserves the mathematical task and DOK.
export function reviewVariants(form) {
  const n = form + 2;
  const a = n + 3;
  const b = n + 6;
  const base = 20 + 10 * n;
  const rate = 5 + n;
  const factor = (1 + rate / 100).toFixed(2);
  const area = a * b;
  const sum = a + b;
  const q = (prompt, options, explanation) => [prompt, options.map(String), explanation];
  const why = (question, correct, first, second) => [question, [correct, first, second]];
  const reasoning = (prompt, options, explanation, evidence) => [...q(prompt, options, explanation), evidence];
  return [
    [
      q(`Practice attendance follows ${base}(${factor})ᵗ, where t is weeks. What does ${factor} describe?`,
        [`A ${rate}% increase each week`, `An increase of ${factor} people each week`, `A ${rate}% decrease each week`, 'The starting attendance'],
        `The factor is 1 + ${rate}/100.`),
      reasoning(`A group pays ${n}(${a} + ${b}r) dollars for r drills. A student says the fee for one more drill is ${b} dollars. Which correction is valid?`,
        [`Each extra drill adds ${n*b} dollars for the group.`, `Each extra drill adds ${n*a} dollars.`, `Each extra drill adds ${n} dollars.`, 'The fee doubles each time.'],
        'The group fee applies to all participants each time.',
        why('Which comparison supports your answer?', `The value at r = 1 exceeds the value at r = 0 by ${n*b}.`, 'The value at r = 0 is zero.', 'The quantity outside the parentheses changes with r.'))
    ],
    [
      q(`A banner is (x + ${a}) feet by (x + ${b}) feet. What area remains after removing an x-by-x square?`,
        [`${sum}x + ${area}`, `x² + ${sum}x + ${area}`, `${area}x + ${sum}`, `${sum}x`],
        'Expand the product, then subtract the square’s area.'),
      reasoning(`Two signs have areas (x + ${a})(x + ${b}) and (x + ${a})(x + ${n}). A student says their difference stays constant. What is the actual difference?`,
        [`6x + ${6*a}`, `${6*a}`, `3x + ${3*a}`, `6x + ${area}`],
        `Factor out x + ${a}. The remaining difference is ${b} − ${n} = 6.`,
        why('Why does the student’s claim fail?', 'The remaining linear term varies with x.', 'The two x² terms add together.', 'The two areas are equal for every x.'))
    ],
    [
      q(`Solve ${n}x + ${a} = ${n*b+a}.`, [b, a, b+n, n], `Subtract ${a} and divide by ${n}.`),
      reasoning(`A ball’s height is h(t) = −(t + ${n})(t − ${b}). A student says both zeros are possible landing times. Which time fits the situation after release?`,
        [`${b} seconds`, `−${n} seconds`, `${a} seconds`, `${b+n} seconds`],
        'The factors give one zero before release and one after.',
        why('Which reasoning rules out the other zero?', 'Elapsed time after release must be nonnegative.', 'A negative leading coefficient rules out negative zeros.', 'Only positive numbers can make any factor zero.'))
    ],
    [
      q(`Solve −${n}x > −${n*b}.`, [`x < ${b}`, `x > ${b}`, `x ≤ ${b}`, `x < −${b}`], 'Dividing by a negative number reverses the inequality.'),
      reasoning(`A bonus is earned only when −(x − ${n})(x − ${b}) > 0. A student includes both endpoints. Which set works?`,
        [`${n} < x < ${b}`, `${n} ≤ x ≤ ${b}`, `x < ${n} or x > ${b}`, `x > ${b}`],
        'Between the zeros the factors have opposite signs, so their negated product is positive.',
        why('Why must each endpoint be removed?', 'The expression equals zero at both endpoints.', 'The expression is negative at both endpoints.', 'Every value on the interval is also a zero.'))
    ],
    [
      q(`A ticket booth sells ${b+n} tickets. Adult tickets cost $6, student tickets cost $4, and sales total $${6*n+4*b}. How many adult tickets were sold?`,
        [n, b, a, n+b], 'Every adult ticket adds $2 above the all-student total.'),
      reasoning(`Two plans satisfy x + y = ${b+n} and 6x + 4y = ${6*n+4*b}. A student subtracts four times the first equation from the second. Which equation follows?`,
        [`2x = ${2*n}`, `2y = ${2*n}`, `10x = ${2*n}`, `2x = ${6*n+4*b}`],
        'Subtracting 4x + 4y from 6x + 4y leaves 2x.',
        why('Why is this step useful?', 'It eliminates y while preserving every common solution.', 'It shows y must equal zero.', 'It replaces the system with an unrelated condition.'))
    ],
    [
      q(`Which point lies on y = 2x − ${n}?`,
        [`(${a}, ${2*a-n})`, `(${a}, ${2*a+n})`, `(${a}, ${2*a})`, `(${a}, ${a-n})`],
        `Substituting x = ${a} gives ${2*a-n}.`),
      reasoning(`A coach changes the scale on a graph of y = 2x − ${n}. The grid squares look different. Which claim about (${a}, ${2*a-n}) is valid?`,
        ['The point is still a solution.', 'The point becomes a solution only if both axes use the same scale.', 'The point now has the opposite y-value.', 'Changing the scale changes the slope in the equation.'],
        'Rescaling the picture does not alter the relationship between coordinates.',
        why('Which check proves the claim?', `Substitution still gives 2(${a}) − ${n} = ${2*a-n}.`, 'The grid squares look more like rectangles.', 'Every point on the graph has the same y-coordinate.'))
    ],
    [
      q(`For what x do f(x) = x + ${a} and g(x) = 2x − 3 have the same output?`,
        [b, a, n, 2*b], `Set x + ${a} = 2x − 3 and solve.`),
      reasoning(`A(x) = ${base} + 2x and B(x) = ${base-3*n} + 5x give two practice fees. For which x is A cheaper than B?`,
        [`x > ${n}`, `x < ${n}`, `x = ${n}`, `x ≥ ${n}`],
        `The fees tie at x = ${n}. B then grows by $3 more per unit.`,
        why('Which observation supports this range?', 'After the break-even point, B has the larger rate.', 'A always costs less because its rate is lower.', 'The starting fees are equal.'))
    ],
    [
      q(`A team store has ${base} items initially and loses 20% of its remaining stock each week. Which model gives stock after t weeks?`,
        [`${base}(0.8)ᵗ`, `${base}(1.2)ᵗ`, `${base} − 20t`, `${base}(0.2)ᵗ`], 'The model keeps 80% of the previous week’s stock each week.'),
      reasoning(`Practice views at weeks 0, 1, and 2 are ${base}, ${2*base}, and ${4*base}. What should a model predict for week 3 if the pattern continues?`,
        [8*base, 6*base, 5*base, 7*base], 'The views double each week.',
        why('Why use an exponential model?', 'Successive ratios are equal while successive differences change.', 'Successive differences are equal.', 'Week 0 has a nonzero count.'))
    ],
    [
      q(`Predicted points follow ŷ = ${base} + ${n}x, where x is minutes of practice. How does the prediction change for one additional minute?`,
        [`Increases by ${n} points`, `Increases by ${base} points`, `Decreases by ${n} points`, `Increases by ${base+n} points`],
        'The coefficient on x is the predicted change per minute.'),
      reasoning(`A model for practice minutes x and points is ŷ = ${base} + ${n}x. A player with x = ${a} scores ${base+n*a+b} points. How does this result compare with the prediction?`,
        [`The player scores ${b} points above the prediction.`, `The player scores ${b} points below the prediction.`, `The player scores ${n} points above the prediction.`, 'The score matches the prediction.'],
        `The model predicts ${base+n*a} points.`,
        why('Which calculation measures the gap?', 'Subtract predicted points from observed points.', 'Subtract practice minutes from observed points.', 'Divide predicted points by practice minutes.'))
    ]
  ];
}
