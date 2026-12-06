'use strict';
(() => {
  const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
  const artRoot=new URL('./',document.currentScript.src);
  const views={
    games:{title:'Games',caption:'Class links, game controls, and student progress',tone:'blue',cover:'midnight-coaster/coaster-photo.webp'},
    results:{title:'Live Results & Session Summaries',caption:'Scores, strengths, and standards to practice',tone:'mint'},
    makeup:{title:'Make-up work',caption:'Upload files and assign them from your class rosters',tone:'peach'},
    standards:{title:'TN Standards & DOK',caption:'Find grades 9–12 standards and plan tasks by DOK',tone:'teal'},
    conferences:{title:'Parent Teacher Conference',caption:'Print an individual student summary',tone:'hotpink'},
    tests:{title:'Tests',caption:'Open tests and follow student answers',tone:'orange'},
    activity:{title:'Student Activity',caption:'See active work and open student responses',tone:'lavender'}
  };
  window.organizeTeacherDashboard=({activityShelf})=>{
    const app=document.getElementById('app');
    const tools=document.getElementById('dashboard-tools');
    if(!app||!tools)return;
    for(const id of ['teacher-lesson','teacher-game-builder','teacher-hall-pass']){
      const panel=document.getElementById(id);
      if(!panel)continue;
      if(id==='teacher-lesson')panel.firstElementChild.textContent='Teacher Lesson';
      const body=el('div');
      body.className='dashboard-tool-content';
      body.append(...[...panel.children].slice(1));
      panel.append(body);
      tools.append(panel);
    }
    for(const panel of tools.querySelectorAll(':scope > details')){
      panel.addEventListener('toggle',()=>{
        if(!panel.open)return;
        for(const other of tools.querySelectorAll(':scope > details[open]')){
          if(other!==panel)other.open=false;
        }
      });
    }
    const home=el('div');
    home.className='dashboard-home-nav';
    tools.after(home);
    for(const [key,config] of Object.entries(views)){
      const a=el('a');
      a.href='#dashboard-'+key;
      a.className='dashboard-destination';
      a.dataset.tone=config.tone;
      if(config.cover){
        const picture=el('img');
        picture.src=new URL(config.cover,artRoot).href;
        picture.alt='';
        a.append(picture);
      }
      const copy=el('span');
      copy.append(el('strong',config.title),el('span',config.caption));
      a.append(copy);
      tools.append(a);
    }
    if(!document.getElementById('conference-workspace'))tools.querySelector('[data-tone="hotpink"]')?.remove();
    const more=el('button','More dashboard tools');
    more.type='button';
    more.className='secondary dashboard-more';
    more.setAttribute('aria-expanded','false');
    function showMore(open){
      app.toggleAttribute('data-show-more',open);
      more.setAttribute('aria-expanded',String(open));
      more.textContent=open?'Hide extra dashboard tools':'More dashboard tools';
    }
    more.addEventListener('click',()=>showMore(!app.hasAttribute('data-show-more')));
    home.append(more);
    const focus=el('section');
    focus.className='dashboard-focus-page';
    focus.hidden=true;
    const back=el('a','← Back to dashboard');
    back.href='#dashboard';
    const heading=el('h2');
    heading.tabIndex=-1;
    focus.append(back,heading);
    app.prepend(focus);
    app.classList.add('dashboard-organized');

    const gameShelf=activityShelf?.block?.closest('section');
    const routes={
      conferences:[document.getElementById('conference-workspace')],
      games:[gameShelf,document.getElementById('game-controls-live'),activityShelf?.controls],
      results:[activityShelf?.block?.closest('label'),document.querySelector('.review-dashboard')],
      makeup:[activityShelf?.makeup],
      standards:[document.getElementById('tn-standards-library')],
      tests:[document.getElementById('assessment-controls')],
      activity:[document.getElementById('dashboard-assignment-filter'),document.getElementById('live-activity')]
    };
    for(const nodes of Object.values(routes))for(const node of nodes.filter(Boolean)){
      if(node.parentNode===app)node.setAttribute('data-dashboard-page-only','');
    }
    let moved=[];
    function display(){
      const key=['#winter-league','#skyline-focus'].includes(location.hash)?'games':location.hash.slice(1).replace(/^dashboard-/,'');
      for(const {node,slot} of moved)slot.replaceWith(node);
      moved=[];
      const config=Object.hasOwn(views,key)?views[key]:null;
      focus.hidden=!config;
      app.toggleAttribute('data-focus-view',Boolean(config));
      if(config){
        heading.textContent=config.title;
        for(const node of routes[key].filter(Boolean)){
          const slot=document.createComment('dashboard slot');
          node.before(slot);
          focus.append(node);
          moved.push({node,slot});
          if(node.tagName==='DETAILS')node.open=true;
          if(key==='makeup'){
            const upload=node.querySelector('#teacher-makeup-upload');
            if(upload)upload.open=true;
          }
        }
        if(key==='results'){
          const reportPanel=document.querySelector('.review-dashboard');
          for(const details of reportPanel?.querySelectorAll('details')||[]){
            if(details.firstElementChild?.textContent==='Full session reports')details.open=true;
          }
        }
        if(!app.hidden){heading.focus({preventScroll:true});focus.scrollIntoView({block:'start'});}
      }else if(location.hash==='#dashboard'){
        tools.scrollIntoView({block:'start'});
      }else if(location.hash.length>1&&!location.hash.startsWith('#setup=')){
        if(location.hash==='#teacher-grades'){
          const roster=document.getElementById('teacher-rosters');
          if(roster){roster.open=true;roster.scrollIntoView({block:'start'});}
          else showMore(true);
        }
        const target=document.getElementById(location.hash.slice(1));
        if(target&&app.contains(target)){
          if(!tools.contains(target))showMore(true);
          if(target.tagName==='DETAILS')target.open=true;
        }
      }
    }
    const shortcutTargets={
      '[data-open-standards]':'#dashboard-results',
      '[data-open-teacher-grades]':'#teacher-grades',
      '[data-winter-controls]':'#dashboard-games',
      '[data-open-teacher-lesson]':'#teacher-lesson'
    };
    for(const [selector,target] of Object.entries(shortcutTargets)){
      document.querySelector(selector)?.addEventListener('click',()=>{
        if(app.hidden)return;
        if(location.hash===target)display();else location.hash=target;
      },true);
    }
    window.addEventListener('hashchange',display);
    display();
  };
})();
