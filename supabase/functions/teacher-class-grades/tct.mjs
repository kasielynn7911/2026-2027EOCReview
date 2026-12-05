const DAY=86400000;
const origin=Date.parse('2026-11-30T00:00:00Z');
const iso=time=>new Date(time).toISOString().slice(0,10);
const key=name=>String(name??'').normalize('NFC').trim().toLowerCase();
const pct=(earned,possible)=>possible?earned/possible:null;
export function tctPeriod(day){
  const start=origin+Math.floor((Date.parse(day)-origin)/(14*DAY))*14*DAY;
  return {from:iso(start),middle:iso(start+7*DAY),to:iso(start+13*DAY),firstEnd:iso(start+6*DAY)};
}
export function mergeRoster(registry,manual){
  const enrolled=registry.map(person=>({...person}));
  const lookup=new Map();
  for(const person of enrolled){
    const names=lookup.get(key(person.name))||[];
    names.push(person);lookup.set(key(person.name),names);
  }
  const mapping=new Map();
  for(const row of manual){
    const matching=lookup.get(key(row.name))||[];
    const matched=enrolled.find(person=>person.id===row.student)||(matching.length===1?matching[0]:null);
    if(matched)mapping.set(row.id,matched.id);
    else enrolled.push({id:row.id,name:row.name,manual:true});
  }
  return {enrolled,mapping};
}
function findStudent(roster,row){
  const byId=roster.find(person=>person.id===row.student);
  if(byId)return byId.id;
  const matches=roster.filter(person=>key(person.name)===key(row.name));
  return matches.length===1?matches[0].id:null;
}
function extremes(standards,direction){
  if(!standards.length)return [];
  const sorted=[...standards].sort((a,b)=>direction*(a.earned/a.possible-b.earned/b.possible));
  return sorted.filter(x=>x.earned*sorted[0].possible===sorted[0].earned*x.possible);
}
export function tctSummary(roster,evidence,submissions,targets,matches){
  const groups=new Map(roster.map(person=>[person.id,{id:person.id,name:person.name,username:person.username,
    work:new Map(),standards:new Map(),total:0,earned:0,possible:0,submissions:0}]));
  for(const row of [...evidence,...submissions]){
    const id=findStudent(roster,row);
    const ambiguous=roster.filter(person=>key(person.name)===key(row.name)).length>1;
    const slot=id||'unmatched:'+key(row.name);
    if(!groups.has(slot))groups.set(slot,{id:null,name:row.name,ambiguous,work:new Map(),
      standards:new Map(),total:0,earned:0,possible:0,submissions:0});
    const summary=groups.get(slot);
    const work=Number(row.work||1),earned=Number(row.earned||0),possible=Number(row.possible||0);
    summary.work.set(row.activity,(summary.work.get(row.activity)||0)+work);
    summary.total+=work;summary.earned+=earned;summary.possible+=possible;
    summary.submissions+=row.submitted?1:0;
    if(row.standard&&possible){
      const standard=String(row.standard).trim().toUpperCase();
      if(!standard)continue;
      const item=summary.standards.get(standard)||{standard,earned:0,possible:0};
      item.earned+=earned;item.possible+=possible;
      summary.standards.set(standard,item);
    }
  }
  const chosen=new Map();
  for(const row of matches){
    const target=targets.find(person=>person.id===row.regular_student&&person.scope===row.regular_scope);
    if(target)chosen.set(row.tct_student,target);
  }
  const reserved=new Set([...chosen.values()].map(target=>target.scope+':'+target.id));
  return [...groups.values()].map(item=>{
    let target=chosen.get(item.id);
    if(!target&&item.id){
      const TCT=roster.filter(person=>key(person.name)===key(item.name));
      const hits=targets.filter(person=>key(person.name)===key(item.name));
      if(TCT.length===1&&hits.length===1&&!reserved.has(hits[0].scope+':'+hits[0].id))target=hits[0];
    }
    const standards=[...item.standards.values()].sort((a,b)=>a.standard.localeCompare(b.standard));
    const fraction=pct(item.earned,item.possible);
    return {...item,target:target||null,work:[...item.work.entries()],standards,
      best:extremes(standards,-1),lowest:extremes(standards,1),fraction,
      points:fraction===null?null:Math.min(10,Math.max(0,Math.round(1000*fraction)/100))};
  }).sort((a,b)=>a.name.localeCompare(b.name));
}
export function applyTct(rows,periodRows,regularRoster,summary,scope){
  const credits=[];
  const earned=summary.filter(person=>person.target?.scope===scope&&person.points>0);
  const adjustments=new Map();
  for(const person of earned){
    const candidates=periodRows.filter(row=>findStudent(regularRoster,row)===person.target.id&&row.category!=='participation'&&Number(row.possible)>0)
      .sort((a,b)=>a.earned/a.possible-b.earned/b.possible||
        a.day.localeCompare(b.day)||String(a.activity).localeCompare(String(b.activity)));
    const lowest=candidates[0];
    if(!lowest)continue;
    const before=lowest.earned/lowest.possible;
    const after=Math.min(1,before+person.points/100);
    const id=JSON.stringify([person.target.id,lowest.day,lowest.category,lowest.activity,lowest.earned,lowest.possible]);
    adjustments.set(id,after);
    credits.push({student:person.target.name,day:lowest.day,activity:lowest.activity,category:lowest.category,before,after});
  }
  return {credits,records:rows.map(row=>{
    const id=JSON.stringify([findStudent(regularRoster,row),row.day,row.category,row.activity,row.earned,row.possible]);
    if(!adjustments.has(id))return row;
    return {...row,baseEarned:row.earned,earned:Math.round(adjustments.get(id)*row.possible*10000)/10000};
  })};
}
