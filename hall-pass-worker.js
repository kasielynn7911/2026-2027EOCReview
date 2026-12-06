'use strict';
const validPaths=['teacher.html','wright.html','biology/teacher.html'];
const validTargets=['teacher-hall-pass','dashboard','dashboard-tests','dashboard-results'];
self.addEventListener('push',event=>{
  let data={};
  try{data=event.data?.json()||{};}catch{}
  const path=validPaths.includes(data.path)?data.path:'teacher.html';
  const target=validTargets.includes(data.target)?data.target:'teacher-hall-pass';
  const url=new URL(path,self.registration.scope);
  url.hash=target;
  const title=typeof data.title==='string'?data.title.slice(0,80):'Hall Pass';
  const body=typeof data.body==='string'?data.body.slice(0,200):'A student joined the waitlist.';
  event.waitUntil(self.registration.showNotification(title,{body,data:{url:url.href}}));
});
self.addEventListener('notificationclick',event=>{
  const url=event.notification.data.url;
  event.notification.close();
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const existing=windows.find(client=>client.url.split('#')[0]===url.split('#')[0]);
    if(existing){
      await existing.focus();
      if(existing.url!==url)await existing.navigate(url);
    }else await self.clients.openWindow(url);
  })());
});
