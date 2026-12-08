'use strict';
(()=>{
const doc=document, root=doc.documentElement, main=doc.querySelector('main');
const account=window.tomcatStudent;
const block=Number(new URLSearchParams(location.search).get('block')||1);
if(!main||!account||![1,3,4,5].includes(block)||doc.getElementById('student-dashboard-tiles'))return;
const lookup=id=>doc.getElementById(id);
function el(tag,text){const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;return node}
const nav=el('nav');nav.id='student-dashboard-tiles';nav.setAttribute('aria-label','Student dashboard');nav.hidden=true;
const grid=el('ul');grid.className='student-tile-grid';
nav.append(el('h1','Student Dashboard'),el('p','Choose a tile to open your classwork.'),grid);
const anchor=lookup('student-live-teacher-lesson')||lookup('hall-pass-student-slot');
if(anchor)anchor.before(nav);else main.prepend(nav);
const items=[
 ['Bellwork','student-bellwork','#f8f58a'],
 ['Announcements & Agenda','student-agenda','#ff91df'],
 ['Teacher Lesson','student-live-teacher-lesson','#ff76cc'],
 ['Student Lesson','student-independent-lesson','#c4ff62'],
 ['Proposed Project Ideas','student-project-proposals','#52f5d4'],
 ['Guided Notes','student-guided-notes','#ffaaa2'],
 ['Video Lessons','student-video','#9adaff'],
 ['Quick Challenge','student-quick-challenge','#cdb2ff'],
 ['Exit Tickets','student-exit-ticket','#ffbd82'],
 ['Hall Pass','student-hall-pass','#eaff72'],
 ['Tests','student-tests','#ffd097'],
 ['Make-up Work','makeup','#ffb3be'],
 ['Weekly Assignments','assignments','#adf4b2'],
 ['Plot Quest: Points on a Graph','student-plot-quest','#84ffda'],
 ['Algebra Case Files: Find the Clues','student-algebra-case-files','#ffd84b'],
 ['Games','games','#a3dcff']
].map(([label,id,color])=>{
 const li=el('li'), button=el('button');button.type='button';button.className='student-tile-link';
 button.style.setProperty('--student-tile-color',color);button.setAttribute('aria-controls',id);
 const caret=el('span','▸');caret.setAttribute('aria-hidden','true');button.append(caret,el('span',label));
 li.hidden=true;li.append(button);grid.append(li);
 button.addEventListener('click',()=>{
   if(root.hasAttribute('data-bellwork-first')||!signedIn())return;
   const node=target(id);if(!node||!displayed(node))return;
   const detail=node.tagName==='DETAILS'?node:id==='student-live-teacher-lesson'?node.querySelector('#class-lock-in:not([hidden])'):id==='student-project-proposals'?node.querySelector('details'):null;
   if(detail&&!detail.open){
     const trigger=detail.querySelector('summary');
     if(trigger)trigger.click();else detail.open=true;
   }
   const heading=detail?.querySelector('summary')||node.querySelector('h2,h3,summary')||node;
   if(!heading.matches('summary,a,button,input,[tabindex]'))heading.tabIndex=-1;
   node.classList.add('student-tile-target');
   heading.focus({preventScroll:true});
   node.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 });
 return {id,li};
});
function signedIn(){const student=account.account?.();return Boolean(student&&Number(student.block)===block&&!student.needsPassword)}
function target(id){
 const node=lookup(id);
 return id==='assignments'?node?.closest('section')||node:node;
}
function displayed(node){return !node.closest('[hidden]')}
function sync(){
 const visible=signedIn()&&!root.hasAttribute('data-bellwork-first');
 let any=false;
 for(const {id,li} of items){
   const node=target(id), show=visible&&Boolean(node&&displayed(node));
   if(li.hidden===show)li.hidden=!show;
   any||=show;
 }
 const showNav=visible&&any;
 if(nav.hidden===showNav)nav.hidden=!showNav;
 if(root.hasAttribute('data-student-dashboard-tiles')!==showNav)root.toggleAttribute('data-student-dashboard-tiles',showNav);
}
let pending=false;
function deferSync(){
 if(pending)return;pending=true;
 requestAnimationFrame(()=>{pending=false;sync();});
}
const observer=new MutationObserver(records=>{
 if(records.some(r=>!nav.contains(r.target)))deferSync();
});
observer.observe(main,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
observer.observe(root,{attributes:true,attributeFilter:['data-bellwork-first','data-student-access']});
doc.addEventListener('classroom-student-session',deferSync);
doc.addEventListener('classroom-bellwork-gate',deferSync);
Promise.resolve(account.ready).then(deferSync,deferSync);
sync();
})();