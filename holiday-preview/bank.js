const basketball = [
 ["SSE.A.1.b",2,"Attendance is modeled by 24(1.08)ᵗ. What does the 1.08 represent?","A growth factor of 8% per period|An increase of 1.08 people per period|The initial attendance|A decrease of 8% per period",0],
 ["APR.A.1",2,"A rectangular sign measures (x + 5) by (x + 2). An x by x square is cut from it. What area remains?","x² + 7x + 10|7x + 10|10x + 7|7x² + 10",1],
 ["REI.B.3.a",3,"A shot follows h(t) = −t² + 6t + 7. When does it reach floor level after release?","−1 second|6 seconds|7 seconds|8 seconds",2,"Which reasoning supports your answer?","Both zeros represent times after release.|The two zeros are −1 and 7. Only 7 is after release.|The vertex gives the time when the height is zero.",1],
 ["REI.B.3.b",3,"A team earns a bonus when −(x − 2)(x − 8) > 0. When does it earn the bonus?","x < 2 or x > 8|2 ≤ x ≤ 8|x > 8|2 < x < 8",3,"Why are the endpoints excluded?","They make the product zero and the inequality is strict.|They make the product positive.|The leading coefficient is negative.",0],
 ["REI.C.4",2,"A group buys 20 tickets. Adult tickets cost $5 and student tickets cost $3. The total is $76. How many adult tickets were sold?","6|8|12|16",1],
 ["REI.D.5",2,"A line on the court plan is modeled by y = 2x − 1. Which point is on that line?","(3, 7)|(5, 3)|(−3, 5)|(3, 5)",3],
 ["REI.D.6",3,"On the same graph, f(x) = x + 2 and g(x) = 2x − 1 meet at (3, 5). Which value solves f(x) = g(x)?","x = 2|x = 3|x = 5|x = −1",1,"What does the intersection tell you?","The functions have different outputs at that x.|Both functions output 5 when x = 3.|Both functions output 3 when x = 5.",1],
 ["F.LE.A.2",2,"A store has 100 hats at week 0, 80 at week 1 and 64 at week 2. Which exponential model fits?","H(t) = 100(0.8)ᵗ|H(t) = 100(1.2)ᵗ|H(t) = 100 − 20t|H(t) = 80(0.8)ᵗ",0],
 ["S.ID.C.5",2,"A model predicts points from minutes played with ŷ = 12 + 2.5x. How does the predicted score change per additional minute?","It rises by 12 points.|It rises by 14.5 points.|It rises by 2.5 points.|It falls by 2.5 points.",2],
 ["REI.D.6",3,"League fees are A(x) = 15 + 3x and B(x) = 9 + 5x. When is A cheaper than B?","x < 3|x = 3|x ≥ 3|x > 3",3,"Which comparison justifies your result?","They tie at x = 3 and A has the smaller rate.|A starts higher and grows faster.|They tie at x = 6 and B has the smaller rate.",0]
];
const relay = [
 ["SSE.A.1.b",2,"Practice attendance follows S(t) = 40(1.25)ᵗ. Enter its percent increase per round without the % sign.",25,"Show how you got the rate from 1.25.","25% is (1.25 − 1) × 100."],
 ["APR.A.1",2,"The team banner measures (x + 4) by (x + 3). An x-by-x square is removed. What is the coefficient of x in the remaining area?",7,"Expand or show the two terms that combine.","(x + 4)(x + 3) − x² = 7x + 12."],
 ["REI.B.3.a",3,"A flight path is above the floor between the two zeros of (t − 2)(8 − t). Enter the time at which the object finally comes back to floor level.",8,"Find both zeros and explain which one ends the flight.","The zeros are 2 and 8. At t = 8, the later zero, the flight ends."],
 ["REI.B.3.b",3,"How many integers satisfy x² − 10x + 21 < 0?",3,"Show the bounds and explain why they are excluded.","(x − 3)(x − 7) < 0 between 3 and 7. The strict inequality allows only 4, 5, and 6."],
 ["REI.C.4",2,"There are 18 tickets. Adult tickets cost $5 and child tickets cost $2. The total is $54. How many adult tickets were bought?",6,"Write the two equations or show a substitution.","x + y = 18 and 5x + 2y = 54. Subtracting twice the first equation gives 3x = 18."],
 ["REI.D.5",2,"The point (4, k) lies on y = 2x − 3. Enter k.",5,"Show how you checked the ordered pair.","2(4) − 3 = 5, so (4, 5) lies on the line."],
 ["REI.D.6",3,"A parabola f(x) = x² and a horizontal line g(x) = 9 intersect twice. Which positive input is a solution of f(x) = g(x)?",3,"Identify both intersection points and explain why only one input fits.", "(−3, 9) and (3, 9). Only the second intersection has a positive x-coordinate."],
 ["F.LE.A.2",2,"An exponential model gives 6, 18 and 54 at periods 0, 1 and 2. What is its value at period 3?",162,"Find and apply the common ratio.","18 ÷ 6 = 54 ÷ 18 = 3. The next value is 54 × 3 = 162."],
 ["S.ID.C.5",2,"A model predicts total points by ŷ = 7 + 2.5x, where x is rounds played. What is the predicted increase from round 2 to round 8?",15,"Use the rate and include its units.","The predicted score increases 2.5 points per round. Six more rounds give an increase of 15 points."],
 ["REI.D.6",3,"Two offers are A(x) = 2x + 11 and B(x) = 5x − 1. What is the first whole-number input where B pays more?",5,"Find the equal-pay input and justify the next value.","A = B at x = 4. The steeper B line is higher for x > 4, making 5 the first whole number."]
];
