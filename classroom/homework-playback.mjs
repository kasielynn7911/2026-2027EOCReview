export function homeworkPlayback({signedIn}){
  const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
  const panel=node('details');
  panel.className='homework-playback';
  const video=Object.assign(node('video'),{controls:true,preload:'metadata',playsInline:true,hidden:true});
  video.setAttribute('aria-label','Homework recording');
  const file=Object.assign(node('input'),{type:'file',accept:'video/*,.webm,.mp4,.mov'});
  const speed=node('select');
  for(const rate of [.5,.75,1,1.25,1.5,2,3,4])speed.append(new Option(rate+'×',String(rate),rate===1,rate===1));
  const controls=node('div');
  controls.className='teacher-grades-filters';
  controls.hidden=true;
  const back=Object.assign(node('button','Back 10 seconds'),{type:'button'});
  const forward=Object.assign(node('button','Forward 10 seconds'),{type:'button'});
  const clear=Object.assign(node('button','Close recording'),{type:'button'});
  const status=node('p');status.setAttribute('role','status');
  function label(text,input){
    const wrapper=node('label',text);
    wrapper.append(input);
    return wrapper;
  }
  controls.append(label('Playback speed',speed),back,forward,clear);
  panel.append(node('summary','Homework recording playback'),
    node('p','Open an approved recording from your device. The file plays locally in this browser.'),
    label('Recording file',file),controls,video,status);
  let source;
  function release(){
    if(source){
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(source);
      source=undefined;
    }
    video.hidden=controls.hidden=true;
  }
  function reset(){
    release();
    file.value='';
    speed.value='1';
    status.textContent='';
  }
  clear.addEventListener('click',()=>{reset();file.focus();});
  panel.addEventListener('toggle',()=>{if(!panel.open)reset();});
  window.addEventListener('pagehide',reset);
  file.addEventListener('change',()=>{
    release();
    status.textContent='';
    if(!signedIn()||!panel.open){reset();return;}
    const recording=file.files[0];
    if(!recording)return;
    if(!recording.type.startsWith('video/')&&!/\.(webm|mp4|mov)$/i.test(recording.name)){
      reset();status.textContent='Choose a video recording.';return;
    }
    source=URL.createObjectURL(recording);
    video.src=source;
    video.hidden=controls.hidden=false;
    speed.value='1';
    video.playbackRate=1;
    status.textContent='Opening '+recording.name+'…';
  });
  video.addEventListener('loadedmetadata',()=>{if(source)status.textContent='Recording ready.';});
  video.addEventListener('error',()=>{
    if(!source)return;
    reset();
    status.textContent='This browser could not open the recording. Try a supported WebM or MP4 file.';
  });
  speed.addEventListener('change',()=>{
    if(signedIn()&&source)video.playbackRate=Number(speed.value);
  });
  function seek(seconds){
    if(signedIn()&&source&&Number.isFinite(video.duration))
      video.currentTime=Math.min(video.duration,Math.max(0,video.currentTime+seconds));
  }
  back.addEventListener('click',()=>seek(-10));
  forward.addEventListener('click',()=>seek(10));
  return panel;
}
