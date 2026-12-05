'use strict';
const validTargets=['teacher.html','wright.html','biology/teacher.html'];
self.addEventListener('push',event=>{
  let path='teacher.html';
  try{
    const requested=event.data?.json().path;
    if(validTargets.includes(requested))path=requested;
  }catch{}
  event.waitUntil(self.registration.showNotification('Hall Pass',{
    body:'A student joined the waitlist.',
    data:{url:new URL(path,self.registration.scope).href}
  }));
});
self.addEventListener('notificationclick',event=>{
  const url=event.notification.data.url+'#teacher-hall-pass';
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
