// Each scenario stays within the skill practiced at its checkpoint.
const choice = (prompt, answer, distractors, explanation) => ({
  prompt, options: [answer, ...distractors].map(String), explanation
});
const number = (prompt, answer, explanation) =>
  choice(prompt, answer, [answer + 1, answer - 2, answer + 4], explanation);

const scenarios = {
  'A1.N.Q.A.1:a': [
    (a,b) => number(`The school track map marks 0 meters at the starting line. Each tick marks another ${a} meters. How far from the start is the fifth tick?`, 5*a, 'Multiply the number of intervals by meters per interval.'),
    (a,b) => number(`A chart for the food drive labels two neighboring marks ${b} and ${b+a} cans. The marks are evenly spaced. What is the next label?`, b+2*a, 'Subtract neighboring labels to find the scale, then add that interval.'),
    (a,b) => number(`A weather chart has ticks at ${b}, ${b+a}, and ${b+2*a}°F. How many degrees does one interval represent?`, a, 'Subtract consecutive tick labels.'),
    (a,b) => number(`A savings graph starts at $${b} and each step on the vertical axis is $${a}. The account has $${b+3*a}. How many steps above the first label should the point go?`, 3, 'Subtract the starting label and divide by the amount per step.'),
    (a,b) => number(`On a park map, one grid interval represents ${a} meters. The picnic area and playground are 4 intervals apart. A student has already walked ${a} meters toward the playground. How many meters remain?`, 3*a, 'Find the total distance using the map scale, then subtract the distance already walked.'),
    (a,b) => number(`A fundraiser graph has a first label of $${b} and a fourth label of $${b+3*a}. What should the second label be if the scale is even?`, b+a, 'There are three equal intervals between the first and fourth labels. Divide the difference by three, then add one interval.'),
    (a,b) => choice(`A school wants a graph with six equal intervals starting at 0 and reaching ${6*a} tickets. Which tick size should it use?`, `${a} tickets`, [`${2*a} tickets`, `${3*a} tickets`, `${6*a} tickets`], 'Divide the total range by the required number of intervals.'),
    (a,b) => number(`A trail sign shows elevations from ${b} to ${b+8*a} meters across eight evenly spaced intervals. A campsite is at the mark two intervals below the top. What is its elevation?`, b+6*a, 'Find the size of one interval, then subtract two intervals from the top label.')
  ],
  'A1.N.Q.A.1:b': [
    (a,b) => number(`A relay team runs ${a} kilometers in practice. How many meters is that?`, 1000*a, 'Multiply kilometers by 1,000 meters per kilometer.'),
    (a,b) => number(`A lab pours ${a} liters of water into a tank. How many milliliters is that?`, 1000*a, 'One liter is 1,000 milliliters.'),
    (a,b) => number(`A club meeting lasts ${a} minutes. How many seconds is that?`, 60*a, 'Multiply by 60 seconds per minute.'),
    (a,b) => number(`Two ribbons measure ${a} meters and ${b} centimeters. How many centimeters long are they together?`, 100*a+b, 'Convert meters to centimeters before adding.'),
    (a,b) => number(`A coach needs ${a} meters of tape. A roll has ${100*a+b} centimeters. How many centimeters will be left?`, b, 'Convert the needed length to centimeters and subtract it from the roll length.')
  ],
  'A1.N.Q.A.1:c': [
    (a,b) => choice(`A school records its snack sales on ${a} different days. To graph how sales change over time, what belongs on the horizontal axis?`, 'Day', ['Snacks sold', 'Snack price in dollars', 'Students who bought snacks'], 'Time is the input. Sales are the measured output.'),
    (a,b) => choice(`A gardener records the height of a plant over ${a} weeks. Which vertical-axis label names the measured output and its unit?`, 'Plant height (cm)', ['Time (weeks)', 'Plant height (weeks)', 'Time (cm)'], 'The output is the plant’s height, which can be measured in centimeters.'),
    (a,b) => choice(`A bus starts with ${b} gallons of fuel. A chart tracks how much fuel remains as the bus travels. Which pair of labels fits this chart?`, 'Distance traveled (mi), fuel remaining (gal)', ['Distance traveled (gal), fuel remaining (mi)', 'Time (mi), fuel remaining (gal)', 'Distance traveled (mi), speed (mph)'], 'Distance is the input. Fuel remaining is the output. Use units that match each quantity.'),
    (a,b) => choice(`A fundraiser sells tickets for $${a} each. To compare the number sold with the money collected, which quantity is the input?`, 'Number of tickets sold', ['Total money collected', 'Price per ticket', 'Change given'], 'The total money collected depends on how many tickets are sold.')
  ],
  'A1.N.Q.A.1:d': [
    (a,b) => number(`A track meet report rounds distances to the nearest whole meter. A jump measures ${a}.68 meters. What goes on the report?`, a+1, 'The tenths digit is 6, so round up.'),
    (a,b) => choice(`A scale reads ${b}.37 kilograms. The lab records mass to the nearest tenth. Which value should it record?`, `${b}.4 kg`, [`${b}.3 kg`, `${b}.37 kg`, `${b+1} kg`], 'The hundredths digit is 7, so the tenths digit rounds up.'),
    (a,b) => number(`The bus can travel ${10*a+3} miles on its remaining fuel. Round that distance to the nearest ten miles.`, 10*a, 'The ones digit is 3, so round down to the nearest ten.'),
    (a,b) => choice(`A ruler is marked only in whole centimeters. Which of these measurements for a board about ${b} centimeters long matches that precision?`, `${b} cm`, [`${b}.42 cm`, `${b}.419 cm`, `${b}.4238 cm`], 'Use the requested whole-centimeter precision.')
  ],
  'A1.A.SSE.A.1:a': [
    (a,b) => choice(`A bike shop charges $${b} to start a rental and $${a} per hour. In the expression ${b} + ${a}h, which part changes when the rental lasts longer?`, `${a}h`, [b, a, 'Both terms change'], 'The hourly charge depends on h. The starting fee is fixed.'),
    (a,b) => choice(`A fundraiser has already raised $${b}. It earns $${a} for each shirt sold. What does ${a} in the expression ${b} + ${a}s represent?`, 'Dollars earned per shirt', ['Dollars already raised', 'Total dollars raised', 'Number of shirts sold'], 'The coefficient of s gives the amount earned for one more shirt.')
  ],
  'A1.A.SSE.A.1:b': [
    (a,b) => choice(`A theater orders ${a}(r + ${b}) chairs for ${a} rooms. Each room has r regular chairs plus some accessible chairs. What does r + ${b} represent?`, 'All chairs in one room', ['Accessible chairs in all rooms', 'All chairs in all rooms', 'The number of rooms'], 'The expression inside the parentheses counts one room’s chairs.'),
    (a,b) => choice(`A concession stand builds ${a} identical packs using ${a}(s + ${b}) snacks. What does the entire product represent?`, 'The total number of snacks across all packs', ['The number of packs', 'The snacks in only one pack', 'The extra snacks in one pack'], 'Multiply snacks per pack by the number of packs.')
  ],
  'A1.A.CED.A.1': [
    (a,b) => number(`A field trip costs $${b} for supplies plus $${a} per student. The budget is $${b+5*a+1}. What is the greatest number of students the club can pay for?`, 5, 'Subtract the fixed cost, divide by the per-student cost, then round down.'),
    (a,b) => number(`A club has $${b} saved and earns $${a} per week. Its target is $${b+7*a}. How many weeks will it take?`, 7, 'Model the balance with a fixed start and a weekly increase. Solve for the weeks.')
  ],
  'A1.A.CED.A.2': [
    (a,b) => choice(`A tank starts with ${b} gallons and drains ${a} gallons each minute. What equation relates gallons left, y, to minutes, x?`, `y = ${b} − ${a}x`, [`y = ${b} + ${a}x`, `y = ${a} − ${b}x`, `y = ${b+a}x`], 'The starting amount is the intercept. Draining gives the rate a negative sign.')
  ],
  'A1.A.APR.A.1:multiply': [
    (a,b) => choice(`A garden bed is (x + ${a}) feet wide and (x + ${b}) feet long. Which expanded expression gives its area in square feet?`, `x² + ${a+b}x + ${a*b}`, [`x² + ${a*b}`, `x² + ${a+b}x + ${a+b}`, `2x + ${a*b}`], 'Multiply the dimensions and combine the two terms that contain x.')
  ],
  'A1.A.REI.B.2:b': [
    (a,b) => choice(`A trail marker at mile ${b} is exactly ${a} miles from both water stations. What mile numbers are the stations at?`, `${b-a} and ${b+a}`, [`${b} and ${b+a}`, `${b+a} only`, `${b-a} only`], 'A distance of a miles from the marker can be measured in either direction.')
  ],
  'A1.A.REI.B.3:a': [
    (a,b) => number(`A square patio has an area of ${a*a} square feet. A border increases its side length by ${b} feet. How long is one side after the border is added?`, a+b, 'Take the positive square root of the area to find the original side length, then add the increase.'),
    (a,b) => choice(`A sensor compares a rocket’s height to a marked line. The signed difference in feet is h(t) = ${a*a} − (t − ${b})². At what positive times is the rocket at the marked line?`, `${b-a} and ${b+a} seconds`, [`${b} and ${b+a} seconds`, `${b-a} seconds only`, `${b+a} seconds only`], 'Set h(t) to zero. The elapsed time can be a units below or above b.')
  ],
  'A1.A.REI.C.4': [
    (a,b) => number(`A school play sells ${a+b} tickets. Student tickets cost $4 and adult tickets cost $7. The total is $${4*a+7*b}. How many adult tickets were sold?`, b, 'If all tickets were $4, the difference in revenue would be $3 for each adult ticket.'),
    (a,b) => number(`A store sells ${a+b} bikes and trikes altogether. They have ${2*a+3*b} wheels total. How many trikes are there?`, b, 'Give each vehicle two wheels first. Each remaining wheel belongs to a trike.')
  ],
  'A1.F.IF.B.6': [
    (a,b) => number(`A runner is at ${b} meters after 2 seconds and ${b+4*a} meters after 6 seconds. What is the average speed between those times in meters per second?`, a, 'Divide the change in distance by the four-second interval.'),
    (a,b) => number(`At noon, a tank holds ${b+3*a} liters. Three hours later it holds ${b} liters. What is its average rate of change in liters per hour?`, -a, 'Subtract the starting volume from the ending volume, then divide by three hours.')
  ],
  'A1.F.IF.C.7:quadratic': [
    (a,b) => choice(`A ball’s height in feet is h(t) = ${b} − (t − ${a})², where t is in seconds. When and at what height does it reach the highest point?`, `${a} seconds at ${b} feet`, [`${b} seconds at ${a} feet`, `0 seconds at ${b} feet`, `${a} seconds at ${b-a} feet`], 'The squared part is zero at t = a. At every other time, subtracting it lowers the height.')
  ],
  'A1.F.LE.A.2:exponential': [
    (a,b) => choice(`A school video has ${b} views when it is shared. In the model, the total number of views doubles each day. Which function gives V(d) after d days?`, `V(d) = ${b} · 2ᵈ`, [`V(d) = ${b} + 2d`, `V(d) = 2 · ${b}ᵈ`, `V(d) = ${b} · d²`], 'Start with the initial count and multiply by 2 once for each day.')
  ],
  'A1.S.ID.A.1': [
    (a,b) => number(`Four students logged ${b}, ${b+a}, ${b+2*a}, and ${b+5*a} minutes reading. What is the mean number of minutes?`, b+2*a, 'Add all four values and divide by four.'),
    (a,b) => number(`Five teams scored ${b+4*a}, ${b}, ${b+3*a}, ${b+a}, and ${b+2*a} points. What is the median?`, b+2*a, 'Order the five scores and select the third.')
  ]
};

export function wordProblem(stage, tier, index) {
  const deck = scenarios[stage.id] || scenarios[stage.code];
  if (!deck) return null;
  const version = Math.floor(index / deck.length);
  const a = 4 + version + tier;
  const b = 19 + 3*version + 7*tier;
  return deck[index % deck.length](a,b);
}
