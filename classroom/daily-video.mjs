let api;
function youtubeReady(){
  if(window.YT?.Player)return Promise.resolve(window.YT);
  if(!api)api=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('YouTube could not load. Check whether it is allowed on this device.')),12000);
    const previous=window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady=()=>{
      clearTimeout(timer);
      previous?.();
      resolve(window.YT);
    };
    const script=document.createElement('script');
    script.src='https://www.youtube.com/iframe_api';
    script.onerror=()=>{clearTimeout(timer);reject(Error('YouTube could not load.'));};
    document.head.append(script);
  }).catch(error=>{api=null;throw error;});
  return api;
}

export function youtubeId(value){
  try{
    const url=new URL(value.trim());
    if(!['https:','http:'].includes(url.protocol))return null;
    const host=url.hostname.toLowerCase(), parts=url.pathname.split('/').filter(Boolean);
    const id=host==='youtu.be'?parts[0]:
      ['www.youtube.com','youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host)?
        (parts[0]==='watch'?url.searchParams.get('v'):['shorts','embed','live'].includes(parts[0])?parts[1]:null):null;
    return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:null;
  }catch{return null;}
}

export async function createLessonPlayer(mount,source,{teacher=false,onEnded,onBlocked,onError,onPlay,onPause}={}){
  if(source.youtube){
    const YT=await youtubeReady();
    const frame=document.createElement('div');
    mount.replaceChildren(frame);
    return await new Promise((resolve,reject)=>{
      let settled=false;
      const timer=setTimeout(()=>{
        if(settled)return;
        settled=true;
        player.destroy();
        reject(Error('The embedded video did not open.'));
      },14000);
      const player=new YT.Player(frame,{
        width:'100%',height:'100%',videoId:source.youtube,
        playerVars:{controls:teacher?1:0,disablekb:teacher?0:1,fs:teacher?1:0,playsinline:1,origin:location.origin},
        events:{
          onReady(){
            if(settled)return;
            settled=true;clearTimeout(timer);
            player.getIframe().title='YouTube lesson video';
            resolve({
              time:()=>player.getCurrentTime()||0,
              playing:()=>player.getPlayerState()===YT.PlayerState.PLAYING,
              play:()=>player.playVideo(),
              pause:()=>player.pauseVideo(),
              seek:time=>player.seekTo(time,true),
              destroy:()=>player.destroy()
            });
          },
          onStateChange(event){
            if(event.data===YT.PlayerState.ENDED)onEnded?.();
            if(event.data===YT.PlayerState.PLAYING)onPlay?.();
            if(event.data===YT.PlayerState.PAUSED)onPause?.();
          },
          onAutoplayBlocked(){onBlocked?.();},
          onError(){
            const error=Error('This YouTube video is unavailable for embedding. Ask your teacher to use another video.');
            if(!settled){settled=true;clearTimeout(timer);player.destroy();reject(error);}
            else onError?.(error.message);
          },
        }
      });
    });
  }

  const video=document.createElement('video');
  let allowedTime=0,expectedSeek=null,wanted=false,lastTick=performance.now();
  video.src=source.url;
  video.controls=teacher;
  video.playsInline=true;
  video.preload='metadata';
  video.disablePictureInPicture=!teacher;
  video.disableRemotePlayback=!teacher;
  if(!teacher)video.addEventListener('contextmenu',event=>event.preventDefault());
  const seek=time=>{expectedSeek=time;allowedTime=time;video.currentTime=time;};
  if(!teacher){
    video.addEventListener('timeupdate',()=>{
      const tick=performance.now();
      if(!video.seeking&&video.currentTime>=allowedTime-.15&&
        video.currentTime<=allowedTime+Math.max(.8,(tick-lastTick)/1000+.35))allowedTime=video.currentTime;
      lastTick=tick;
    });
    video.addEventListener('seeking',()=>{
      if(expectedSeek!==null&&Math.abs(video.currentTime-expectedSeek)<.35)return;
      if(Math.abs(video.currentTime-allowedTime)>.35)seek(allowedTime);
    });
    video.addEventListener('seeked',()=>{expectedSeek=null;});
    video.addEventListener('ratechange',()=>{if(video.playbackRate!==1)video.playbackRate=1;});
  }
  video.addEventListener('play',()=>{if(!teacher&&!wanted)video.pause();else onPlay?.();});
  video.addEventListener('pause',()=>onPause?.());
  video.addEventListener('ended',()=>onEnded?.());
  video.addEventListener('error',()=>onError?.('The uploaded video could not play on this device.'));
  mount.replaceChildren(video);
  return {
    time:()=>video.currentTime||0,
    playing:()=>!video.paused&&!video.ended,
    play(){wanted=true;return video.play().catch(()=>onBlocked?.());},
    pause(){wanted=false;video.pause();},
    seek,
    destroy(){wanted=false;video.pause();video.removeAttribute('src');video.load();video.remove();},
  };
}
