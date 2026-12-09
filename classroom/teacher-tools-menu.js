'use strict';
(()=>{
 const root=document.querySelector('.teacher-dashboard-header .dashboard-header-actions'),app=document.getElementById('app');
 if(!root||!app||document.getElementById('teacher-tools-menu'))return;
 const node=(tag,txt)=>{const el=document.createElement(tag);if(txt)el.textContent=txt;return el};
 const outbound=(text,href)=>{const a=node('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';return a};
 const menu=node('details'),summary=node('summary','Teacher Tools'),panel=node('div');
 menu.id='teacher-tools-menu';panel.className='teacher-tools-shortcuts';menu.append(summary,panel);
 const slot=root.querySelector('#standards-summary-shortcut')||root.firstElementChild;
 if(slot)slot.after(menu);else root.append(menu);
 const kinvo=root.querySelector('#kinvo-dashboard-shortcut')||outbound('Kinvo','https://kinvo.kinvolved.com/app/#/teacher/dashboard');
 const math=root.querySelector('.ttd-mathfigures-link')||outbound('MathFigures','https://mathfigures.com/');
 const standards=root.querySelector('#standards-summary-shortcut'),grades=root.querySelector('#teacher-grades-shortcut');
 if(standards)standards.textContent='Standards Summary';
 const kickboard=outbound('Kickboard','https://next.kickboardforschools.com/#/interactionsDashboard');
 kickboard.id='kickboard-dashboard-shortcut';
 for(const item of [kinvo,math,standards,grades,kickboard].filter(Boolean)){
  item.classList.add('ttd-tool-shortcut');panel.append(item);
  item.addEventListener('click',()=>{menu.open=false;});
 }
 const branded='https://www.theteachersdashboard.com/classroom-edition/teacher.html';
 const tools=[
  ['Edit assignment questions','#question-editor-shortcut',branded+'?view=student-assignment'],
  ['Teacher Uploads','.ttd-upload-shortcut',branded+'?teacherTool=uploads'],
  ['Share to Board','#ttd-share-board',branded+'?teacherTool=board'],
 ];
 for(const [label,selector,fallback] of tools){
  const shortcut=node('a',label);shortcut.href=fallback;shortcut.className='ttd-tool-shortcut';
  shortcut.addEventListener('click',event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const control=root.querySelector(selector);
   menu.open=false;
   if(!control||control.hidden||control.disabled)return;
   event.preventDefault();control.click();
  });
  panel.append(shortcut);
 }
 const requested=new URLSearchParams(location.search).get('teacherTool');
 const target=requested==='uploads'?'.ttd-upload-shortcut':requested==='board'?'#ttd-share-board':'';
 if(target){
  const openRequested=()=>{
   const control=root.querySelector(target);
   if(app.hidden||!control||control.hidden||control.disabled)return;
   requestedObserver.disconnect();control.click();
  };
  const requestedObserver=new MutationObserver(openRequested);
  requestedObserver.observe(app,{attributes:true,attributeFilter:['hidden']});
  requestedObserver.observe(root,{childList:true,subtree:true});
  openRequested();
 }
 let oldObserver;
 function moveExistingToggle(){
  const more=document.getElementById('more-dashboard-tools');
  if(!more||panel.contains(more))return;
  more.classList.add('ttd-tool-shortcut','ttd-tool-expander');
  panel.append(more);oldObserver?.disconnect();
  const rename=()=>{
   const text=more.getAttribute('aria-expanded')==='true'?'Hide extra sections':'Show all dashboard sections';
   if(more.textContent!==text)more.textContent=text;
  };
  rename();
  new MutationObserver(rename).observe(more,{attributes:true,attributeFilter:['aria-expanded'],childList:true});
  more.addEventListener('click',()=>{menu.open=false;});
 }
 moveExistingToggle();
 if(!panel.querySelector('#more-dashboard-tools')){
  oldObserver=new MutationObserver(moveExistingToggle);oldObserver.observe(root,{childList:true});
 }
 const visibility=()=>{menu.hidden=app.hidden;if(menu.hidden)menu.open=false;};
 visibility();new MutationObserver(visibility).observe(app,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('pointerdown',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;});
 document.addEventListener('keydown',e=>{if(menu.open&&e.key==='Escape'&&menu.contains(document.activeElement)){menu.open=false;summary.focus();}});
})();