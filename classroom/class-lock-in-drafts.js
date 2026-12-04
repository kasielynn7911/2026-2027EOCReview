'use strict';
window.createClassLockInDrafts=({headers,onStatus})=>{
  const state=new Map();
  function get(scope){
    if(!state.has(scope))state.set(scope,{version:null,content:null,pending:null,timer:null,loading:null,saving:null,uploads:0});
    return state.get(scope);
  }
  const request=(scope,action,data={})=>window.ClassLockIn.call(scope,action,{teacher:true,...data},headers());
  function load(scope){
    const draft=get(scope);
    if(draft.version!==null)return Promise.resolve(draft);
    draft.loading??=request(scope,'draft_load').then(data=>{
      draft.version=data.version;
      draft.content=data.content;
      return draft;
    }).finally(()=>{draft.loading=null;});
    return draft.loading;
  }
  async function flush(scope){
    const draft=get(scope);
    clearTimeout(draft.timer);
    if(draft.saving){
      await draft.saving;
      return flush(scope);
    }
    if(!draft.pending)return load(scope);
    const content=draft.pending;
    draft.saving=(async()=>{
      await load(scope);
      onStatus(scope,'Saving draft…');
      const {version}=await request(scope,'draft_save',{version:draft.version,content});
      draft.version=version;
      draft.content=content;
      if(draft.pending===content)draft.pending=null;
      onStatus(scope,'Draft saved.');
    })().finally(()=>{draft.saving=null;});
    await draft.saving;
    return draft.pending?flush(scope):draft;
  }
  function update(scope,content){
    if(!scope)return;
    const draft=get(scope);
    draft.pending=content;
    clearTimeout(draft.timer);
    onStatus(scope,'Draft changes pending…');
    draft.timer=setTimeout(()=>void flush(scope).catch(error=>onStatus(scope,error.message)),400);
  }
  async function upload(scope,kind,file){
    const draft=get(scope);
    draft.uploads++;
    try{
      const {asset,url}=await request(scope,'draft_upload',{kind,name:file.name});
      const data=new FormData();
      data.append('cacheControl','0');
      data.append('',new Blob([file],{type:asset.type}),file.name);
      const result=await fetch(url,{method:'PUT',body:data,signal:AbortSignal.timeout(120000)});
      if(!result.ok)throw Error('Could not save the uploaded file. Try uploading that file again.');
      return asset;
    }finally{draft.uploads--;}
  }
  function invalidate(scope){
    const draft=get(scope);
    if(!draft.pending&&!draft.saving&&draft.uploads===0)state.delete(scope);
  }
  addEventListener('beforeunload',event=>{
    if([...state.values()].some(draft=>draft.pending||draft.uploads)){
      event.preventDefault();
      event.returnValue=true;
    }
  });
  return {load,update,flush,upload,invalidate,file:(scope,kind)=>request(scope,'draft_file',{kind})};
};
