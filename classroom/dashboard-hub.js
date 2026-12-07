'use strict';
(() => {
  const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
  const artRoot=new URL('./',document.currentScript.src);
  const colors={
    'teacher-rosters':'#a8ff9f','teacher-bellwork':'#f9f87b','teacher-exit-ticket':'#ffb47c',
    'teacher-video':'#99d8ff','teacher-guided-notes':'#ff8278','teacher-agenda':'#f770df',
    'teacher-quick-challenge':'#c4aff6','teacher-lesson':'#ff6dc7','teacher-game-builder':'#63f5e3',
    'teacher-hall-pass':'#f3ff6b','teacher-games':'#84caff','teacher-results':'#a2fca5',
    'teacher-makeup':'#ffb878','teacher-standards':'#75f5e0','teacher-conference':'#ff8ad6',
    'teacher-tests':'#ffc078','teacher-activity':'#e4beff','teacher-semester-time':'#7ef7ce'
  };
  const hex=/^#[0-9a-f]{6}$/i;
  function ink(color){
    const channels=color.slice(1).match(/../g).map(part=>{
      const c=parseInt(part,16)/255;
      return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
    });
    return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722>.179?'#000000':'#ffffff';
  }

  window.mountDashboardBoxColors=({tools,settings})=>{
    if(!tools||!settings)return;
    const key='teacher-dashboard-box-colors:'+location.pathname;
    let saved={};
    try{
      const stored=JSON.parse(localStorage.getItem(key)||'{}');
      if(stored&&typeof stored==='object'&&!Array.isArray(stored))saved=stored;
    }catch{}
    const panel=el('details'), options=el('div'), status=el('p');
    panel.className='dashboard-box-colors';options.className='dashboard-box-color-options';
    status.setAttribute('role','status');
    panel.append(el('summary','Dashboard box colors'),options,status);
    settings.append(panel);
    function persist(){
      try{localStorage.setItem(key,JSON.stringify(saved));status.textContent='Colors saved on this browser.';}
      catch{status.textContent='Colors applied for this visit. This browser could not save them.';}
    }
    function render(){
      options.replaceChildren();
      for(const tile of tools.querySelectorAll(':scope > details[id]')){
        const summary=tile.querySelector(':scope > summary');
        if(!summary)continue;
        const defaultColor=colors[tile.id]||'#75f5e0';
        const apply=()=>{
          const color=hex.test(saved[tile.id]||'')?saved[tile.id]:defaultColor;
          tile.dataset.dashboardColored='';
          tile.style.setProperty('--dashboard-tile-color',color);
          tile.style.setProperty('--dashboard-tile-ink',ink(color));
          return color;
        };
        const title=summary.querySelector('strong')?.textContent||summary.firstChild?.textContent.trim()||summary.textContent.trim();
        const input=Object.assign(el('input'),{type:'color',value:apply()});
        const label=el('label',title+' '), row=el('div');
        label.append(input);
        const reset=Object.assign(el('button','Reset'),{type:'button'});
        reset.setAttribute('aria-label','Reset '+title+' color');
        reset.disabled=!saved[tile.id];
        input.addEventListener('input',()=>{
          saved[tile.id]=input.value;apply();reset.disabled=false;
        });
        input.addEventListener('change',persist);
        reset.addEventListener('click',()=>{
          delete saved[tile.id];input.value=apply();reset.disabled=true;persist();
        });
        row.append(label,reset);options.append(row);
      }
    }
    render();
    new MutationObserver(render).observe(tools,{childList:true});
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
      panel.append(body);tools.append(panel);
    }

    const block=activityShelf?.block;
    const gameShelf=block?.closest('section');
    const resultClass=block?el('label','Class '):null;
    if(block){
      const picker=el('select');
      const sync=()=>{
        picker.replaceChildren(...[...block.options].map(option=>option.cloneNode(true)));
        picker.value=block.value;
      };
      sync();resultClass.append(picker);
      new MutationObserver(sync).observe(block,{childList:true,subtree:true,attributes:true});
      block.addEventListener('change',sync);
      picker.addEventListener('change',()=>{
        block.value=picker.value;
        block.dispatchEvent(new Event('change',{bubbles:true}));
      });
    }
    const dropdowns={};
    function addDropdown(key,title,nodes,cover){
      const content=nodes.filter(Boolean);
      if(!content.length)return;
      const panel=el('details'),summary=el('summary'),body=el('div');
      panel.id='teacher-'+key;
      body.className='dashboard-tool-content';
      if(cover){
        const img=el('img');img.src=new URL(cover,artRoot).href;img.alt='';img.loading='lazy';
        img.className='dashboard-tool-cover';summary.append(img);
      }
      summary.append(el('strong',title));
      body.append(...content);panel.append(summary,body);tools.append(panel);
      dropdowns[key]=panel;
      if(['standards','tests','results'].includes(key)){
        panel.addEventListener('toggle',()=>{
          if(panel.open){
            const inner=content.find(node=>node.tagName==='DETAILS');
            if(inner)inner.open=true;
          }
        });
      }
      return panel;
    }
    addDropdown('games','Games',[gameShelf,document.getElementById('game-controls-live'),activityShelf?.controls],
      'midnight-coaster/coaster-photo.webp');
    addDropdown('results','Live Results & Session Summaries',[resultClass,document.querySelector('.review-dashboard')]);
    const makeup=addDropdown('makeup','Make-up work',[activityShelf?.makeup]);
    makeup?.addEventListener('toggle',()=>{
      if(makeup.open){
        const upload=makeup.querySelector('#teacher-makeup-upload');
        if(upload)upload.open=true;
      }
    });
    addDropdown('standards','TN Standards & DOK',[document.getElementById('tn-standards-library')]);
    const conference=addDropdown('conference','Parent Teacher Conference',[document.getElementById('conference-workspace')]);
    if(conference)dropdowns.conferences=conference;
    addDropdown('tests','Tests',[document.getElementById('assessment-controls')]);
    addDropdown('activity','Student Activity',[document.getElementById('dashboard-assignment-filter'),document.getElementById('live-activity')]);

    tools.addEventListener('toggle',event=>{
      const panel=event.target;
      if(panel.parentElement!==tools||!panel.open)return;
      for(const other of tools.querySelectorAll(':scope > details[open]'))if(other!==panel)other.open=false;
    },true);
    window.mountDashboardBoxColors({tools,settings:document.getElementById('dashboard-appearance')});

    const home=el('div');
    home.className='dashboard-home-nav';
    tools.after(home);
    const more=Object.assign(el('button','More Dashboard Tools'),{type:'button',id:'more-dashboard-tools'});
    const header=document.querySelector('.dashboard-header-actions')||document.getElementById('teacher-settings-toggle')?.parentElement;
    (header||home).append(more);
    const syncHeader=()=>{more.hidden=app.hidden;};
    syncHeader();
    new MutationObserver(syncHeader).observe(app,{attributes:true,attributeFilter:['hidden']});
    function showMore(open){
      app.toggleAttribute('data-show-more',open);
      more.setAttribute('aria-expanded',String(open));
      more.textContent=open?'Hide Extra Dashboard Tools':'More Dashboard Tools';
    }
    showMore(false);
    more.addEventListener('click',()=>showMore(!app.hasAttribute('data-show-more')));
    app.classList.add('dashboard-organized');

    function display(){
      const hash=location.hash.slice(1);
      const key=['winter-league','skyline-focus'].includes(hash)?'games':hash.replace(/^dashboard-/,'');
      const panel=Object.hasOwn(dropdowns,key)?dropdowns[key]:null;
      if(panel){
        panel.open=true;
        if(key==='results'&&location.hash==='#dashboard-results'){
          const reportPanel=document.querySelector('.review-dashboard');
          for(const details of reportPanel?.querySelectorAll('details')||[]){
            if(details.firstElementChild?.textContent==='Full session reports')details.open=true;
          }
        }
        if(!app.hidden)panel.scrollIntoView({block:'start'});
        return;
      }
      if(hash==='dashboard'){tools.scrollIntoView({block:'start'});return;}
      if(hash==='teacher-grades'){
        const roster=document.getElementById('teacher-rosters');
        if(roster){roster.open=true;roster.scrollIntoView({block:'start'});}
        else showMore(true);
        return;
      }
      if(!hash||hash.startsWith('setup='))return;
      const target=document.getElementById(hash);
      if(!target||!app.contains(target))return;
      const container=target.closest('.dashboard-tools > details');
      if(container)container.open=true;
      else showMore(true);
      if(target.tagName==='DETAILS')target.open=true;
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
