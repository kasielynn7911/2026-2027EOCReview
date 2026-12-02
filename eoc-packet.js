window.EOCPacket = (() => {
  const sections = {
    0: ['Solving Equations', 'Solving and Checking Equations', [
      'Distribute: Multiply every term inside the parentheses. 2(x + 7) = 2x + 14',
      'Isolate the variable: Use the same operation on both sides. 7x + 2 = 23 → 7x = 21 → x = 3',
      'Check: Substitute your answer into the original equation. 7(3) + 2 = 23',
    ]],
    6: ['Functions', 'Functions and Function Notation', [
      'Check the inputs: Each input must have exactly one output. (2, 4) and (2, 7) fail the check because 2 has two outputs.',
      'Read a table: Find the input in the x column. Read the output in the same row.',
      'Evaluate a rule: If g(x) = 2x + 3, then g(4) = 2(4) + 3 = 11.',
    ]],
    10: ['Interpreting Functions', 'What a Function Tells You', [
      'Rate and starting value: In y = mx + b, m is the change in y per one unit of x. The starting value b is the output when x = 0.',
      'Example: In C(n) = 6n + 10, the cost starts at $10 and rises by $6 per item.',
      'Compare representations: Match inputs to outputs. For a linear function, compare rate and starting value.',
    ]],
    14: ['EOC Performance Tasks', 'Modeling and Justifying', [
      'Build the rule: Identify the starting amount and the cost per unit. With a $9 fee and $2 per rental, R(n) = 2n + 9.',
      'Interpret the result: R(4) = 17 means four rentals cost $17.',
      'Check and explain: Name the step you checked and explain the rule. For example, 4(x + 2) = 4x + 8 because 4 multiplies both terms.',
    ]],
    16: ['Grid-In and Short Response', 'Writing and Checking Short Responses', [
      'Grid-in: Solve, verify your value, and record the number. 8x − 5 = 27 → 8x = 32 → x = 4. Check that 8(4) − 5 = 27.',
      'Function value: Replace the input variable with the given number. If p(t) = 5t + 1, then p(3) = 5(3) + 1 = 16.',
      'Short response: State your answer and support it with a calculation or a specific input-output pair.',
    ]],
  };
  const table = (head, rows) => '<table><thead><tr>'+head.map(v=>'<th scope="col">'+v+'</th>').join('')
    +'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const questions = [
    {prompt:'A student solved 5x+9=34 and got x=20. Which statement best describes the error?', visual:'<p>The student correctly reached 5x = 25 before getting x = 20.</p>', options:['multiplied by 5','added incorrectly','divided incorrectly','should distribute first']},
    {prompt:'Solve: 4(2x−3)+8=24.', options:['1','2','3.5','4']},
    {prompt:'Which equation has solution x=6?', options:['3x+7=19','2x−4=8','5+x=10','4x+2=30']},
    {prompt:'A fitness center charges $25 registration plus $15/month. Total cost = $130. Which equation models the situation?', options:['25m + 15 = 130','25 + 15m = 155','25 + 15m = 130','40m = 130']},
    {prompt:'Multi-select: Select ALL equations with a solution of x=4.', options:['2x + 3 = 11','5x − 1 = 21','3(x + 2) = 15','x ÷ 2 + 5 = 7'], multi:true},
    {prompt:'Explain why 3(x+4)=3x+4 is incorrect.'},
    {prompt:'Determine whether the relation shown in a table is a function.', visual:table(['Input','Output'],[[1,3],[2,5],[2,7],[4,9]]), options:['Yes, because each output is different.','Yes, because some inputs appear once.','No, because input 2 has two different outputs.','No, because the outputs are greater than the inputs.']},
    {prompt:'Interpret C(t)=18t and explain C(6).', visual:'<p>C(t) is the total cost in dollars to rent a bike for t hours.</p>'},
    {prompt:'Use a table to determine f(8).', visual:table(['x','f(x)'],[[2,7],[5,13],[8,19],[11,25]]), options:['13','19','25','8']},
    {prompt:'Identify which representation is NOT a function.', options:['{(1, 2), (2, 4), (3, 6)}','y = 3x − 1','{(1, 2), (1, 4), (3, 6)}','{(−2, 4), (0, 4), (2, 4)}']},
    {prompt:'Interpret the meaning of 2.50 in R(n)=2.50n.', visual:'<p>R(n) is the total cost in dollars for n items.</p>'},
    {prompt:'Given h(x)=3x+8, find h(5) and interpret 8.'},
    {prompt:'Complete the table for f(x)=2x−1.', inputs:[0,2,5,10]},
    {prompt:'Determine which representations show the same function.', visual:'<p>For the ordered pairs, compare the outputs at the inputs shown.</p>', options:['Function A: y = 2x + 1','Function B: (0, 1), (1, 3), (2, 5)','Function C: y = x + 1','Function D: (0, 2), (1, 4), (2, 6)'], multi:true},
    {prompt:'Write and analyze a streaming service cost function.', visual:'<p>A streaming service charges a one-time $8 sign-up fee plus $4 per month. Use m for the number of months. Find and interpret the total cost for 7 months.</p>'},
    {prompt:'Analyze another student’s work and justify whether it is correct.', visual:'<p>Tyrese solved 3(x + 2) = 18. He wrote 3x + 6 = 18, then 3x = 12, then x = 4.</p>'},
    {prompt:'Solve 6x+18=60.', grid:true},
    {prompt:'Find f(12) when f(x)=4x−3.', grid:true},
    {prompt:'Determine whether a relation is a function and justify.', visual:'<p>Relation: {(1, 3), (2, 5), (2, 8), (4, 9)}</p>'},
    {prompt:'Write and analyze a phone bill function.', visual:'<p>A phone plan costs $30 per month plus $5 for each gigabyte used. Use x for gigabytes. Find and interpret the total cost for 12 gigabytes.</p>'},
  ];
  function render(q, index, packetSections=sections) {
    const section=packetSections[index];
    const chart=section?'<section class="packet-chart"><h2>Part '+(Object.keys(packetSections).indexOf(String(index))+1)+': '+section[0]
      +'</h2><strong>Anchor chart · '+section[1]+'</strong><ul>'+section[2].map(s=>'<li>'+s+'</li>').join('')+'</ul></section>':'';
    let controls='';
    if(q.options)controls=q.options.map((v,i)=>'<label><input type="'+(q.multi?'checkbox':'radio')+'" name="packet-'+index+'" value="'+i+'"> '+String.fromCharCode(65+i)+'. '+v+'</label>').join('');
    if(q.inputs)controls=table(['x','f(x)'],q.inputs.map((v,i)=>[v,'<input type="text" inputmode="text" maxlength="24" aria-label="f of '+v+'" name="packet-'+index+'" data-entry="'+i+'">']));
    if(q.grid)controls='<label>Answer <input type="text" maxlength="24" name="packet-'+index+'"></label>';
    return chart+'<article class="packet-question" data-question="'+index+'">'+(q.stage?'<p class="practice-stage">'+q.stage+'</p>':'')+'<h3>'+(index+1)+'. '+q.prompt+'</h3>'
      +(q.visual||'')+controls+'<label>Show all work<textarea rows="4" maxlength="550" name="packet-work-'+index+'"></textarea></label></article>';
  }
  function read(card,q) {
    const controls=Array.from(card.querySelectorAll('input'));
    const work=card.querySelector('textarea').value.trim();
    const answer=q.multi?controls.filter(el=>el.checked).map(el=>Number(el.value))
      :q.options?controls.find(el=>el.checked)?.value
      :q.inputs?controls.map(el=>el.value.trim()):q.grid?controls[0].value.trim():work;
    return {answer,work};
  }
  function restore(card,q,response) {
    if(!response)return;
    const {answer,work}=response;
    const controls=Array.from(card.querySelectorAll('input'));
    card.querySelector('textarea').value=work;
    if(q.multi)controls.forEach(el=>el.checked=answer.includes(Number(el.value)));
    else if(q.options)controls.forEach(el=>el.checked=el.value===answer);
    else if(q.inputs)controls.forEach((el,i)=>el.value=answer[i]);
    else if(q.grid)controls[0].value=answer||'';
  }
  function complete(response) {
    return Array.isArray(response?.answer)?response.answer.length>0&&response.answer.every(v=>v!==''):Boolean(response?.answer);
  }
  return {questions,render,read,restore,complete};
})();
