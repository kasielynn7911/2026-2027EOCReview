// Lettered skills are separate stages. Instructional splits keep the state code and a unique stage ID.
const row=(code,title,practice,project)=>({code:'A1.'+code,title,practice,project});
const q=(prompt,answer,wrong,explanation)=>({prompt,options:[answer,...wrong].map(String),explanation});
const numeric=(prompt,answer,explanation)=>q(prompt,answer,[answer+1,answer-2,answer+4],explanation);

const numbered = [
 row('N.Q.A.1','Units, scales and precision',(a,b,k)=>{
   if(k%4===0)return numeric(`A graph axis starts at ${b} and rises by ${a} each tick. What value is at tick 4 after the origin?`,b+4*a,'Add four scale intervals to the first labeled value.');
   if(k%4===1)return numeric(`A walkway is ${a} meters long. How many centimeters is that?`,100*a,'A meter is 100 centimeters.');
   if(k%4===2)return q(`You are making a model of a ${a}-meter walkway. Which quantity belongs on the horizontal axis to show progress along it?`,'Distance along the walkway (m)',['Time of day','Color code','Number of buildings'],'Select a measurable quantity that changes along the path and label its units.');
   return numeric(`Round a measurement of ${b}.42 meters to the nearest meter.`,b,'The tenths digit is less than five.');
 },'Measure your route in two units and defend your choice of graph scale and rounding.'),
 row('A.SSE.A.1','Interpret expressions',(a,b,k)=>q(`A building costs ${a} credits per floor and ${b} credits for a base. In ${a}f + ${b}, what does ${k%2?a:b} represent?`,k%2?'Cost per floor':'Base cost',[k%2?'Base cost':'Cost per floor','Number of floors','Total budget'],'The coefficient gives the unit cost and the constant gives the fixed cost.'),'Use a factored and expanded cost expression to explain two ways of estimating materials.'),
 row('A.SSE.A.2','Rewrite expressions',(a,b,k)=>q(`Which expression equals ${a}x + ${a*b}?`,`${a}(x + ${b})`,[`${a}(x − ${b})`,`x + ${b}`,`${a}x + ${b}`],'Factor out the common coefficient.'),'Create two equivalent area expressions and explain which form helps you plan the layout.'),
 row('A.APR.A.1','Polynomial operations',(a,b,k)=>{
   if(k%3===0)return q(`Expand (x + ${a})(x + ${b}).`,`x² + ${a+b}x + ${a*b}`,[`x² + ${a*b}x + ${a+b+1}`,`x² + ${a+b}x`,`2x + ${a*b}`],'Multiply each term in one factor by each term in the other.');
   if(k%3===1)return q(`Subtract (${a+1}x + ${b}) − (${a}x + 1).`,`x + ${b-1}`,[`x + ${b+1}`,`${2*a+1}x + ${b-1}`,`x + ${b}`],'Distribute the subtraction and combine like terms.');
   return q(`Add (${a}x + 1) + (${b}x + 2).`,`${a+b}x + 3`,[`${a*b}x + 4`,`${a+b}x + 5`,`${a+b+1}x + 3`],'Add the coefficients of like terms.');
 },'Model three connected floor areas with polynomials and compare expansion with symbolic addition.'),
 row('A.CED.A.1','One-variable models',(a,b,k)=>q(`With ${b} credits already spent, each floor costs ${a} credits. A building must cost at most ${b+6*a} credits. Which constraint models x floors?`,`${a}x + ${b} ≤ ${b+6*a}`,[`${a}x + ${b} ≥ ${b+6*a}`,`${b}x = ${a}`,`x + ${b} ≤ ${a}`],'At most sets an upper bound on total cost.'),'Create and solve a purchase constraint and verify the maximum whole number with a neighboring value.'),
 row('A.CED.A.2','Two-variable models',(a,b)=>q(`A lift starts at height ${b} and rises ${a} meters each second. Which equation relates height y to time x?`,`y = ${a}x + ${b}`,[`y = ${a}x − ${b}`,`x = ${a}y + ${b}`,`y = ${a+b}x`],'The rate multiplies time and the start is added.'),'Write and graph two lift plans, then use your graphs to predict heights and explain the limits.'),
 row('A.CED.A.3','Model constraints',(a,b)=>q(`A skyway has at most ${a+b} parts and must use at least ${a} rails r. Which plan (rails, decks) is viable?`,`(${a}, ${b})`,[`(${a-1}, ${b})`,`(${a}, ${b+1})`,`(${a+1}, ${b+1})`],'Both the lower bound on rails and total cap must hold.'),'Create two constraints for a materials budget, graph the feasible region, and compare two feasible designs.'),
 row('A.CED.A.4','Rearrange formulas',(a,b)=>q(`A lift follows h = ${a}t + ${b}. Which formula isolates t?`,`(h − ${b}) ÷ ${a}`,[`(h + ${b}) ÷ ${a}`,`(h − ${a}) ÷ ${b}`,`${a}h − ${b}`],'Subtract the fixed amount and divide by the rate.'),'Rearrange a design formula for two different unknowns and check your formulas with measured values.'),
 row('A.REI.A.1','Justify equation steps',(a,b)=>q(`From ${a}x + ${b} = ${a*3+b}, a player writes ${a}x = ${a*3}. Which operation justifies the step?`,`Subtract ${b} from each side`,[`Add ${b} to each side`,`Divide only the left side by ${a}`,'Swap the x and constant terms'],'Apply the same inverse operation to both sides.'),'Compare two solutions to a design equation, identify an invalid step, and verify the corrected result.'),
 row('A.REI.B.2','Linear and absolute-value equations',(a,b,k)=>{
   if(k%3===0)return numeric(`Solve ${a}x + ${b} = ${a*b+b}.`,b,'Subtract the constant and divide both sides by the coefficient.');
   if(k%3===1)return q(`Solve −${a}x ≤ −${a*b}.`,`x ≥ ${b}`,[`x ≤ ${b}`,`x ≥ −${b}`,`x > ${b}`],'When dividing by a negative, reverse the inequality.');
   return q(`Solve |x − ${b}| = ${a}.`,`${b-a} or ${b+a}`,[`${b-a} only`,`${b+a} only`,`${b} or ${b+a}`],'Absolute value describes distance on both sides of the center.');
 },'Develop limits for a route using linear and absolute-value constraints, then test a boundary case.'),
 row('A.REI.B.3','Quadratic equations and inequalities',(a,b,k)=>k%2?
   q(`On what interval is x² − ${a*a} < 0?`,`−${a} < x < ${a}`,[`x > ${a}`,`x < −${a}`,`−${a} ≤ x ≤ ${a}`],'The upward parabola lies below the axis between its zeros.'):
   q(`Solve (x − ${b})² = ${a*a}.`,`${b-a} or ${b+a}`,[`${b+a} only`,`${b-a} only`,`${b} only`],'Take both square roots before isolating x.'),'Model a curved route, use roots to interpret where it clears or falls below a height, and verify graphically.'),
 row('A.REI.C.4','Systems of linear equations',(a,b)=>numeric(`A crew used ${a+b} parts in total. A reinforced part costs 2 credits and a regular part costs 1. The total cost is ${2*a+b} credits. How many regular parts were used?`,b,'Subtract x + y = total parts from 2x + y = total cost to find reinforced parts. Then subtract that number from the total parts.'),'Create two constraints with distinct rates, solve by two methods, and test your recommendation.'),
 row('A.REI.D.5','Graphs as solution sets',(a,b)=>q(`Which point belongs to the graph y = ${a}x + ${b}?`,`(2, ${2*a+b})`,[`(2, ${2*a+b+1})`,`(0, ${b+1})`,`(1, ${a+b-1})`],'A point is on the graph when its coordinates satisfy the equation.'),'Graph an equation for your course and use two valid points and one rejected point to explain the solution set.'),
 row('A.REI.D.6','Intersections and solutions',(a,b)=>numeric(`Two height graphs intersect at (${a}, ${b}). What x solves f(x) = g(x)?`,a,'At the intersection, the functions have the same output for that input.'),'Compare two route height functions and estimate a crossing with a graph and a table.'),
 row('A.REI.D.7','Systems of inequalities',(a,b)=>q(`Which point is in both y ≥ ${a} and x < ${b}?`,`(${b-1}, ${a})`,[`(${b}, ${a})`,`(${b-1}, ${a-1})`,`(${b+1}, ${a+1})`],'Both statements must be true. An inclusive boundary contains equality.'),'Graph two oblique half-planes on a site diagram and justify a viable design point.'),
 row('F.IF.A.1','Recognize functions',(a,b)=>q(`A rule maps input ${a} to both ${b} and ${b+1}. Is the rule a function?`,'No; one input has two outputs',['Yes; the outputs are ordered','Yes; the outputs are consecutive','No; a function requires every output to be zero'],'A function assigns exactly one output to each input.'),'Represent a course rule as a table and graph, identify a conflict, and revise it to be a function.'),
 row('F.IF.A.2','Function notation',(a,b,k)=>k%2?numeric(`Given f(x,y) = ${a}x + ${b}y, find f(2,3).`,2*a+3*b,'Use 2 for x and 3 for y.'):numeric(`For f(x) = ${a}x + ${b}, evaluate f(3).`,3*a+b,'Replace x with 3 and simplify.'),'Define a score function, use it for three scenarios, and explain each input and output.'),
 row('F.IF.A.3','Geometry as functions',(a,b)=>numeric(`A deck of fixed width ${a} meters has length ${b} meters. With A(l) = ${a}l, find A(${b}).`,a*b,'Area is width times length.'),'Design two deck shapes using area functions and defend which shape better fits the site.'),
 row('F.IF.B.4','Interpret graphs and tables',(a,b)=>q(`A lift-height table begins at time 0 with height ${b} meters. Each second, height increases by ${a} meters. What does the vertical intercept represent?`,`A starting height of ${b} meters`,[`A speed of ${b} meters per second`,`An ending time of ${a} seconds`,`A starting height of ${a+b} meters`],'The vertical intercept is the output at time zero.'),'Represent a lift trip with a table and graph and explain which features indicate the start and rate.'),
 row('F.IF.B.5','Choose a domain',(a,b)=>q(`A game counts installed floors f. The permit allows 0 through ${a+b} floors. What is the sensible domain?`,`Whole numbers from 0 through ${a+b}`,[`All real numbers from 0 through ${a+b}`,`All whole numbers greater than ${a+b}`,'All negative integers'],'Counted floors are whole numbers within the limit.'),'Compare the domain of a continuous length model and a discrete materials model, with three justified inputs.'),
 row('F.IF.B.6','Average rate of change',(a,b)=>numeric(`At time 2 a lift is ${b} meters high. At time 5 it is ${b+3*a} meters high. Find its average rate of change in m/s.`,a,'Subtract heights and divide by the elapsed three seconds.'),'Compare two intervals using both measured values and your graph; explain which average is larger and why.'),
 row('F.IF.C.7','Graph functions',(a,b,k)=>k%3===0?q(`What is the vertex of y = (x − ${a})² + ${b}?`,`(${a}, ${b})`,[`(−${a}, ${b})`,`(${a}, −${b})`,`(0, ${a+b})`],'In vertex form, the vertex is (h, k).'):
   k%3===1?numeric(`Where does y = ${a}x + ${b} cross the y-axis?`,b,'At the y-axis, x is zero.'):
   numeric(`What is the y-intercept of y = ${a} · 2ˣ + ${b}?`,a+b,'At x = 0, the exponential factor is 1.'),'Graph and compare two function families used in a height model, labeling features and explaining the shape.'),
 row('F.IF.C.8','Rewrite to reveal features',(a,b)=>q(`Which pair are the zeros of f(x) = (x − ${a})(x + ${b})?`,`${a} and −${b}`,[`−${a} and ${b}`,`${a} and ${b}`,`0 and ${a+b}`],'Set either factor equal to zero.'),'Rewrite a quadratic in two forms and explain the feature each form reveals about your model.'),
 row('F.IF.C.9','Compare representations',(a,b)=>q(`Function A is y = ${a}x + ${b}. Function B is a line through (0, ${b}) and (1, ${a+b+2}). Which changes faster?`,'Function B',['Function A','Same rate','The rates cannot be compared'],'Compare A’s coefficient with B’s change over one x-unit.'),'Compare two models in different representations using both initial value and rate.'),
 row('F.BF.A.1','Build a function',(a,b)=>q(`Two crews install ${a} and ${b} parts each hour. Which function gives their combined parts after t hours?`,`(${a} + ${b})t`,[`${a*b}t`,`(${a} − ${b})t`,`t + ${a} + ${b}`],'Add the two crews’ hourly contributions.'),'Create component functions for a project and combine them; test whether the combined model fits your results.'),
 row('F.BF.B.2','Transform functions',(a,b,k)=>q(`Compared with f(x) = x² + ${b}, what does f(x) + ${a} do to the graph?`,`Shifts it up ${a}`,[`Shifts it down ${a}`,`Shifts it right ${a}`,`Shifts it left ${a}`],'Adding outside the function increases each output.'),'Transform a route’s original shape twice and compare the original and transformed key features.'),
 row('F.LE.A.1','Linear or exponential',(a,b,k)=>q(k%2?`A crew starts with ${b} parts and adds ${a} each day. What model fits?`:`A supply of ${b} parts is multiplied by ${a} each week. What model fits?`,k%2?'Linear':'Exponential',[k%2?'Exponential':'Linear','Quadratic','Neither; it is constant'],'Fixed differences are linear. Fixed ratios are exponential.'),'Test whether two changing quantities have constant differences or ratios and justify your model choices.'),
 row('F.LE.A.2','Construct linear and exponential models',(a,b,k)=>k%2?q(`A budget starts at ${b} and gains ${a} credits each week. Give a model for week t.`,`${b} + ${a}t`,[`${a} + ${b}t + 1`,`${b} · ${a}ᵗ`,`${b} − ${a}t`],'Add the same amount per time step.'):
   q(`A supply starts at ${b} and is multiplied by ${a} each week. Give a model for week t.`,`${b} · ${a}ᵗ`,[`${b} + ${a}t`,`${a} · ${b+1}ᵗ`,`${b} · ${a+1}ᵗ`],'Start with the initial value and raise the multiplier to the number of time steps.'),'Construct linear and exponential models for two suppliers, compare predictions, and choose based on your needs.'),
 row('F.LE.B.3','Interpret model parameters',(a,b)=>q(`In H(t) = ${b} · ${a}ᵗ, t counts growth cycles. What does ${a} represent?`,'Growth factor per cycle',['Starting value','Number of cycles','Final output after all cycles'],'The base is the multiplier per cycle.'),'Explain how changing the starting value and growth factor separately affects a model, with tables as evidence.'),
 row('S.ID.A.1','Measures of center',(a,b)=>numeric(`Find the median of these sorted build times: ${b}, ${b+a}, ${b+3*a}.`,b+a,'The median is the middle of the ordered values.'),'Measure construction times, compare mean and median, and justify a typical time to report.'),
 row('S.ID.A.2','Spread and distribution',(a,b)=>q(`An unusually high value of ${a*b+50} makes these build times right-skewed. Which pair is resistant to outliers?`,'Median and IQR',['Mean and range','Mean and standard deviation','Midrange and range'],'The median and the IQR focus on middle values.'),'Collect timings, graph the distribution, and defend a choice of center and spread.'),
 row('S.ID.A.3','Compare distributions',(a,b)=>q(`Crew A’s median is ${b} and IQR is ${a}. Crew B’s median is ${b+2} and IQR is ${a+3}. Which crew has the more consistent middle half?`,'Crew A',['Crew B','They are equally consistent','Consistency comes from median alone'],'The smaller IQR means the middle half is less spread out.'),'Compare data from two course designs, justify your conclusion with shape and spread, then check an unusual observation.'),
 row('S.ID.B.4','Scatter plots and fitted models',(a,b)=>numeric(`A fitted line for parts installed is ŷ = ${a}x + ${b}. Predict the value when x = 5.`,5*a+b,'Substitute x = 5 into the fitted model.'),'Collect paired build data, fit a model, use it to predict, and explain when the prediction might fail.'),
 row('S.ID.C.5','Slope and intercept in data',(a,b)=>q(`A fitted lift model predicts height ŷ = ${a}x + ${b}, with x in minutes. What does the slope estimate?`,`${a} meters per minute`,[`${a} minutes per meter`,`${b} meters at the start`,`${a+b} meters per minute`],'Slope is vertical change per unit of the input.'),'Fit a line to data, explain both parameters with units, and note an important limitation.'),
 row('S.ID.C.6','Interpret correlation',(a,b)=>q(`For ${a+b} build trials, software reports r = −0.${80+a%15}. What does that indicate?`,'Strong negative linear association',['Strong positive linear association','Near-zero linear association','The first variable causes the second'],'The sign tells the direction and magnitude indicates strength.'),'Calculate correlation for two sets of trials with technology and explain how a changed observation affects it.'),
 row('S.ID.C.7','Correlation and causation',(a,b)=>q(`Across ${a+b} rounds, more lighting and higher scores occurred together. Which conclusion is supported by association alone?`,'They may be related; another factor could affect both.',['Lighting definitely causes higher scores.','Higher scores definitely cause more lighting.','No relationship can ever exist.'],'An association alone cannot rule out other explanations.'),'Develop a competing explanation for a relationship, plan a fair comparison, and explain what evidence would support causation.')
];

const isolate=(stage,suffix,title,practice,lettered=true)=>({
  ...stage, code:stage.code+(lettered?'.'+suffix:''), id:stage.code+':'+suffix,title,practice
});
const select=(stage,suffix,title,pattern,cycle,lettered=true)=>
  isolate(stage,suffix,title,(a,b,k)=>stage.practice(a,b,k*cycle+pattern),lettered);

function split(stage) {
  const parts=(entries,cycle,lettered=true)=>entries.map(([suffix,title,pattern])=>select(stage,suffix,title,pattern,cycle,lettered));
  switch(stage.code){
    case 'A1.N.Q.A.1':return parts([['a','Graph scale and origin',0],['b','Convert and use units',1],['c','Choose modeling quantities',2],['d','Measurement precision',3]],4);
    case 'A1.A.SSE.A.1':return [
      isolate(stage,'a','Interpret terms and coefficients',stage.practice),
      isolate(stage,'b','Interpret grouped expressions',(a,b)=>q(`A deck uses ${a}(f + ${b}) bricks. If f is the number of floor sections, what does (f + ${b}) represent?`,
        'Total sections, including the fixed extra sections',['Bricks per section','Bricks used on one floor','Sections that are removed'],'Interpret the group as one quantity before multiplying by bricks per section.'))
    ];
    case 'A1.A.APR.A.1':return parts([['multiply','Multiply polynomials',0],['subtract','Subtract polynomials',1],['add','Add polynomials',2]],3,false);
    case 'A1.A.REI.B.2':return [
      isolate(stage,'a','Linear equations and inequalities',(a,b,k)=>stage.practice(a,b,3*k+k%2)),
      select(stage,'b','Absolute-value equations and inequalities',2,3)
    ];
    case 'A1.A.REI.B.3':return parts([['a','Solve quadratic equations',0],['b','Solve quadratic inequalities',1]],2);
    case 'A1.F.IF.A.2':return [
      isolate(stage,'a','Evaluate function notation',stage.practice),
      isolate(stage,'b','Interpret function notation',(a,b)=>q(`If H(t) measures lift height after t seconds, what does H(${a}) = ${b} mean?`,
        `After ${a} seconds the lift is ${b} meters high`,[`After ${b} seconds the lift is ${a} meters high`,`The lift starts ${a} meters high`,`The lift moves ${b} meters each second`],
        'The input is a time. The output is the height at that time.'))
    ];
    case 'A1.F.IF.C.7':return [
      ...parts([['quadratic','Graph quadratics',0],['linear','Graph linear functions',1],['exponential','Graph exponentials',2]],3,false),
      isolate(stage,'absolute','Graph absolute-value functions',(a,b)=>q(`Where is the vertex of y = |x − ${a}| + ${b}?`,`(${a}, ${b})`,
        [`(−${a}, ${b})`,`(${a}, −${b})`,`(0, ${a+b})`],'The absolute value is zero when x equals its horizontal shift.'),false)
    ];
    case 'A1.F.IF.C.8':return [isolate(stage,'a',stage.title,stage.practice)];
    case 'A1.F.IF.C.9':return [
      isolate(stage,'a','Compare two functions',stage.practice),
      isolate(stage,'b','Compare the same function across intervals',(a,b)=>q(`For f(x) = x² + ${b}, compare average rates over [${a}, ${a+1}] and [${a+2}, ${a+3}]. Which is greater?`,
        'The second interval',['The first interval','Both rates are equal','Neither interval has a rate'],'The rates over unit intervals are 2a + 1 and 2a + 5.'))
    ];
    case 'A1.F.BF.A.1':return [isolate(stage,'a',stage.title,stage.practice)];
    case 'A1.F.LE.A.1':return [
      isolate(stage,'a','Compare equal differences and factors',stage.practice),
      isolate(stage,'b','Recognize constant rates',(a,b)=>q(`A crew has ${b} panels and adds ${a} each hour. What change does the model predict over the next two hours?`,
        2*a,[a,2*a+1,2*a+2],'A constant rate adds the same amount in each hour.')),
      isolate(stage,'c','Recognize constant factors',(a,b)=>q(`A display starts with ${b} lights. Each round multiplies the lit count by ${a}. What is the count after two rounds?`,
        b*a*a,[b+2*a,b*a,b*a*a+1],'Multiply the starting count by the growth factor twice.'))
    ];
    case 'A1.F.LE.A.2':return parts([['linear','Construct linear and arithmetic models',1],['exponential','Construct exponential and geometric models',0]],2,false);
    default:return [{...stage,id:stage.code}];
  }
}
export const stages=numbered.flatMap(split);
export const stageByCode=Object.fromEntries([...numbered,...stages].map(stage=>[stage.code,stage]));
export const questionCount=30;
export function practiceQuestion(stage,tier,index){
  const n = index + 1;
  const a = 2 + n + (tier > 1 ? 2 : 0);
  const b = 11 + n + tier * 6;
  const item=stage.practice(a,b,index);
  if(tier===1)return {...item,dok:1};
  const prompt=tier===2?
    'Route audit '+n+'. '+item.prompt+' Use the result to verify the plan.':
    'Design review '+n+'. '+item.prompt+' Explain why a plausible alternative fails.';
  return {...item,prompt,dok:tier};
}
