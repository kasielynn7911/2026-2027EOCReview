"use strict";
const labels = { 1: "Block 1", 3: "Block 3", 4: "Block 4", 5: "TCT" };
const block = Number(new URLSearchParams(location.search).get("block"));
const el = id => document.getElementById(id);
const { cards, addContents, linkFor, thumbnailFor } = window.tomcatGameCards;
const api = "https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-winter-api";
const review = ["Algebra review · Day 1", "Algebra review · Day 2", "Algebra review · Day 3", "Algebra review · Day 4", "Algebra review · Day 5", "Anchor chart packet", "Deliberate practice packet"];
const dates = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-02", "2026-12-02"];
let published = [];
let makeup = [];
let gamesOpen = false;
let gamePolicy;
const iso = date => date.toISOString().slice(0, 10);
const today = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const week = new Date(today + "T12:00:00Z");
week.setUTCDate(week.getUTCDate() - (week.getUTCDay() + 6) % 7);
const dateText = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dayText = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function activity(entry, date) {
  let url;
  try { url = new URL(entry.url, document.baseURI); } catch { return null; }
  if (!["http:", "https:"].includes(url.protocol)) return null;
  const thumbnail = thumbnailFor(url);
  const key=window.ClassroomGames.keyFor(url.href);
  if(key&&(!gamesOpen||['checking','game-locked'].includes(window.ClassroomGames.access(gamePolicy,key))))return null;
  const item = document.createElement("li"), link = document.createElement("a");
  link.className = "activity-tile";
  link.href = url.href;
  addContents(link, entry.title, dayText.format(date), thumbnail);
  item.append(link);
  return item;
}

function render() {
  const end = new Date(week);
  end.setUTCDate(end.getUTCDate() + 6);
  el("week-date").textContent = dateText.format(week) + " – " + dateText.format(end);
  const list = [];
  if (labels[block]) for (let day = 0; day < 7; day++) {
    const date = new Date(week);
    date.setUTCDate(date.getUTCDate() + day);
    const key = iso(date);
    const entries = [...review.flatMap((title, index) => dates[index] === key ?
      [{title,url:"../?day="+(index+1)+"&block="+block}]:[]), ...published.filter(item=>item.date===key)];
    for (const entry of entries) {
      const item = activity(entry, date);
      if (item) list.push(item);
    }
  }
  el("assignments").replaceChildren(...list);
  el("schedule-empty").hidden = list.length > 0;
  const makeUpItems = [...makeup].sort((a,b)=>b.date.localeCompare(a.date)).flatMap(entry=>{
    const date = new Date(entry.date+"T12:00:00Z");
    const item = Number.isNaN(date.valueOf()) ? null : activity(entry,date);
    return item ? [item] : [];
  });
  el("makeup-work").replaceChildren(...makeUpItems);
  el("makeup-empty").hidden = makeUpItems.length > 0;
}

if (!labels[block]) {
  el("class-name").textContent = "Use the class link in Clever.";
  el("games").hidden = true;
  el("makeup").hidden = true;
} else {
  el("class-name").textContent = labels[block];
  el("student-tests").hidden = false;
  el("student-test-link").href = "./tests/?block=" + block;
  window.tomcatClassLock.watch(block,status=>{
    gamesOpen = status === "open";
    el("game-cards").hidden = !gamesOpen;
    el("game-access").hidden = gamesOpen;
    el("game-access").textContent = status === "locked" ? "Games are locked. Weekly assignments and make-up work are below." :
      status === "unavailable" ? "Game access could not be confirmed. The class page will keep checking." : "Checking whether games are open.";
    render();
  });
  function showGames(){
    for(const item of el('game-cards').children){
      const status=window.ClassroomGames.access(gamePolicy,item.dataset.game);
      item.hidden=['checking','game-locked'].includes(status);
    }
  }
  let checking=false;
  async function checkGames(){
    if(document.hidden||checking)return;
    checking=true;
    try{gamePolicy=await window.ClassroomGames.call('policy',{scope:'a:'+block});}
    catch{gamePolicy=null;}
    finally{checking=false;showGames();render();}
  }
  void checkGames();
  setInterval(checkGames,2400);
  for (const [mode, card] of Object.entries(cards)) {
    const item = document.createElement("li"), link = document.createElement("a");
    link.className = "activity-tile";
    link.href = linkFor(mode, block);
    item.dataset.game=mode;item.hidden=true;
    addContents(link, card.title, card.detail, card.image);
    item.append(link);
    if(!card.integratedLevels)item.append(window.classroomLevelLink(mode,block));
    el("game-cards").append(item);
  }
  fetch("https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/tomcat-teacher-builder",{
    method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",signal:AbortSignal.timeout(8000),
    body:JSON.stringify({action:"catalog",block})
  }).then(async response=>{
    if(!response.ok)return;
    const {games}=await response.json();
    for(const game of games){
      const item=document.createElement("li"),link=document.createElement("a");
      link.className="activity-tile";
      const play=new URL("custom/",location.href);
      play.searchParams.set("block",block);
      play.searchParams.set("game",game.id);
      link.href=play.href;
      item.dataset.game='custom:'+game.id;
      const style=window.TomcatGameStyles.styles[game.theme]||window.TomcatGameStyles.styles.sprint;
      addContents(link,game.title,style.label,'thumbnails/'+style.art);
      item.append(link,window.classroomLevelLink("custom:"+game.id,block));
      el("game-cards").append(item);
    }
    showGames();
  }).catch(()=>{});
  fetch(api,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
    body:JSON.stringify({action:"catalog",block})}).then(async response=>{
      if (!response.ok) throw Error();
      const catalog=await response.json();
      published=catalog.schedule || [];
      makeup=catalog.makeup || [];
      render();
    }).catch(()=>{el("schedule-status").textContent="Newly posted assignments are temporarily unavailable. Reload to check again.";});
}
for (const [id,direction] of [["previous",-1],["next",1]]) el(id).addEventListener("click",()=>{
  week.setUTCDate(week.getUTCDate()+7*direction);
  render();
});
render();
