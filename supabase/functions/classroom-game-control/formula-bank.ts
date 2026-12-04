type Formula = {prompt:string; standard:string; tokens:string[]; distractors:string[]; meaning:string};
const round=(prompt:string,standard:string,formula:string,distractors:string,meaning:string):Formula=>
  ({prompt, standard,tokens:formula.split('|'),distractors:distractors.split('|'),meaning});
const algebra=[
 round("Build the formula for the slope between two points.","Rate of change","m =|(y₂ − y₁)|÷|(x₂ − x₁)","(x₂ + x₁)|×","Explain what the numerator and denominator represent, and what the result tells you."),
 round("Build slope-intercept form.","Linear functions","y =|m|x|+|b","−|x²","Name the formula. Explain what m and b tell you about the graph."),
 round("Build the formula for average rate of change of f from a to b.","Average rate of change","AROC =|(f(b) − f(a))|÷|(b − a)","(a + b)|×","Explain how the changes in output and input are used."),
 round("Build the vertex form of a quadratic function.","Quadratic functions","y =|a|(x − h)²|+|k","(x + h)|x³","Explain how to find the vertex from the formula and what the sign of a tells you."),
 round("Build the formula for the discriminant of ax² + bx + c = 0.","Quadratic equations","D =|b²|−|4ac","2a|b³","Explain what a positive, zero, or negative result tells you about real solutions."),
 round("Build an exponential model with starting value a and multiplier b per period.","Exponential functions","y =|a|·|bˣ","bx|+","Explain the starting value and how to tell growth from decay for a positive multiplier.")
];
const biology=[
 round("Build the relationship for population density.","Population ecology","Density =|number of organisms|÷|area","×|number of species","Explain what the result represents and give a possible unit."),
 round("Build the formula for total magnification of a compound microscope.","Microscopy","Total magnification =|eyepiece magnification|×|objective magnification","÷|field of view","Explain the contribution of each lens. Give one example."),
 round("Build the formula for net population change due only to births and deaths.","Population ecology","Population change =|births|−|deaths","×|starting population","Explain why this gives the change and how to interpret a negative result."),
 round("Build the formula for percent change in a measured quantity.","Biology data analysis","Percent change =|(final − initial)|÷|initial|×|100","final|+","Explain why you divide by the initial amount and what a negative result means."),
 round("Build the word equation for photosynthesis. Put carbon dioxide before water and glucose before oxygen.","Photosynthesis","carbon dioxide|+|water|→|glucose|+|oxygen","nitrogen|protein","Name the process and explain the role of light energy."),
 round("Build the word equation for aerobic cellular respiration. Put glucose first and carbon dioxide before water.","Cellular respiration","glucose|+|oxygen|→|carbon dioxide|+|water|+|energy","nitrogen|chlorophyll","Explain what happens to glucose and how cells use the energy released.")
];
export const formulaBank=(scope:string)=>scope.startsWith("b:")?biology:algebra;
