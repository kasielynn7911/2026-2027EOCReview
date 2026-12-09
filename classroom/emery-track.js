/* Emery's Game: dependency-free perspective off-road course. */
(function () {
  'use strict';
  const LENGTH = 920;
  const segments = [
    {at:0, label:'Dirt straight',base:'#a96a42',stripe:'#bb8050',traction:1,drag:0},
    {at:119, label:'Jump hills',base:'#aa693e',stripe:'#c28953',traction:.92,drag:.15},
    {at:263, label:'Mud bog',base:'#604237',stripe:'#744a38',traction:.66,drag:2.7},
    {at:387, label:'Creek crossing',base:'#438d91',stripe:'#66b4b4',traction:.72,drag:2},
    {at:485, label:'Pine trails',base:'#9a623c',stripe:'#a8754b',traction:.91,drag:.25},
    {at:645, label:'Rocky off-road',base:'#826448',stripe:'#a18868',traction:.78,drag:.75},
    {at:768, label:'Finish hills',base:'#a76742',stripe:'#bd8151',traction:.92,drag:.1}
  ];
  const controlKeys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'jump'};
  const cap=(x,a,b)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const noise=(i,k=0)=>{const n=Math.sin((i+1)*78.233+k*954.27)*43758.5413;return n-Math.floor(n);};
  const terrain=(d)=>{for(let i=segments.length-1;i>=0;i--)if(d>=segments[i].at)return segments[i];return segments[0];};
  const bend=(d,run)=>10*Math.sin(d/72)+5*Math.sin(d/29+run*.7)+5*Math.sin(d/135+run*.5);
  const terrainHeight=(d)=>{
    if(d>=387&&d<485)return -.46+.46*Math.cos((d-387)/98*2*Math.PI);
    const ramps=(d>112&&d<257)||(d>770&&d<904);
    const amp=ramps?1.5:d>640&&d<768?.43:.23;
    return Math.sin(d/8.7)*amp+Math.sin(d/30)*.27;
  };
  const roadHalf=d=>d>480&&d<650?3.05:d>385&&d<485?5.2:3.85;
  const humps=[134,162,190,219,791,820,846,873];
  const isJumpHill=d=>humps.some(x=>Math.abs(d-x)<4.2);
  function optionColor(v){
    const s=String(v||'').trim();
    if(/^#[a-f\d]{3,8}$/i.test(s)||/^[a-z]{3,20}$/i.test(s))return s||'#fb446b';
    return '#fb446b';
  }
  function system(){
    const con={left:false,right:false,gas:false,brake:false,jump:false}, direct={...con};
    const down=new Set();
    function refresh(){for(const k of Object.keys(con)) con[k]=Boolean(direct[k]||[...down].some(code=>controlKeys[code]===k));}
    return {con,key(code,v){if(v)down.add(code);else down.delete(code);refresh();},direct(k,v){if(k in direct){direct[k]=!!v;refresh();}},clear(){down.clear();Object.keys(direct).forEach(k=>direct[k]=false);refresh();}};
  }
  function start(canvas, opts={}){
    const ctx=canvas&&canvas.getContext('2d');
    if(!ctx) throw new TypeError('The test drive needs a 2D canvas.');
    const run=cap(parseInt(opts.run,10)||1,1,3), color=optionColor(opts.color), v=String(opts.vehicle||'Dirt bike');
    const bike=/bike|motorcycle|scrambler|enduro/i.test(v), side=/buggy|side.by.side|utv|truck|sxs/i.test(v);
    const parts=(opts.parts&&typeof opts.parts==='object')?Object.values(opts.parts).map(x=>String(typeof x==='object'?x.label??x.name??'':x)).join(' ').toLowerCase():String(opts.parts||'').toLowerCase();
    const traction=/mud|traction|knob|grip|wide/.test(parts)?.09:0;
    const suspension=/shock|race|travel|fork|suspension/.test(parts)?1.17:1;
    const topSpeed=(bike?31:side?27:29)+(/race|turbo|sport|performance/.test(parts)?3:0);
    const keys=system(), con=keys.con;
    const p={d:0,x:0,s:0,vy:0,z:0,time:0,jumps:0,mud:0,creek:0,offroad:0,heading:0,spin:0,lastJump:false,maxSpeed:0};
    let raf=0,last=0,dead=false,finished=false,signal=-1,w=800,h=420,ratio=1;
    const visualViewport=()=>{const b=canvas.getBoundingClientRect();w=Math.max(240,Math.round(b.width||canvas.clientWidth||800));h=Math.max(145,Math.round(b.height||canvas.clientHeight||420));ratio=Math.min(window.devicePixelRatio||1,2);const cw=Math.round(w*ratio),ch=Math.round(h*ratio);if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}ctx.setTransform(ratio,0,0,ratio,0,0);};
    function key(ev,pressed){
      const k=controlKeys[ev.code];if(!k||ev.altKey||ev.ctrlKey||ev.metaKey)return;
      if(pressed&&/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target&&ev.target.tagName||''))return;
      ev.preventDefault();
      keys.key(ev.code,pressed);
    }
    const onDown=ev=>key(ev,true),onUp=ev=>key(ev,false),blur=()=>{keys.clear();last=0;};
    const visibility=()=>{if(document.hidden)blur();};
    window.addEventListener('keydown',onDown,{passive:false});
    window.addEventListener('keyup',onUp,{passive:false});
    window.addEventListener('blur',blur);
    document.addEventListener('visibilitychange',visibility);
    function removeInputs(){window.removeEventListener('keydown',onDown);window.removeEventListener('keyup',onUp);window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',visibility);keys.clear();}
    const poly=(a,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)ctx.lineTo(a[i],a[i+1]);ctx.closePath();ctx.fill();};
    const ellipse=(x,y,rx,ry,fill)=>{if(rx<=0||ry<=0)return;ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();};
    const line=(ax,ay,bx,by,col,lw=1)=>{ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();};
    const txt=(s,x,y,fill='#fff',size=13,align='left')=>{ctx.font='800 '+size+'px system-ui,sans-serif';ctx.fillStyle=fill;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y);};
    const fillRect=(x,y,ww,hh,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,ww,hh);};
    function status(){
      return {distance:Math.round(p.d),progress:Math.min(100,Math.round(p.d/LENGTH*100)),speed:Math.round(p.s*3.6),terrain:terrain(p.d).label,offroad:Math.abs(p.x)>roadHalf(p.d),jumps:p.jumps,airborne:p.z>.035,time:Math.round(p.time*10)/10};
    }
    function step(dt){
      const t=terrain(p.d), off=Math.abs(p.x)>roadHalf(p.d)+.25;
      if(con.gas||p.time>0&&p.d>0)p.time+=dt;
      const crossed=p.d;
      const tractionNow=off?.65:Math.min(1.17,t.traction+traction);
      p.s=cap(p.s+dt*((con.gas?9.5:0)-(con.brake?17:0)-.10*p.s-(off?4.3:0)-t.drag-.42),0,topSpeed);
      p.heading=mix(p.heading,(Number(con.right)-Number(con.left)),Math.min(1,dt*6*tractionNow));
      const dir=((bend(p.d+8,run)-bend(p.d-8,run))/16);
      p.x=cap(p.x+dt*((p.heading*p.s*.29)*tractionNow-dir*p.s*.20),-7.7,7.7);
      if(Math.abs(p.x)>7.28)p.s*=Math.pow(.58,dt);
      p.d=Math.min(LENGTH,p.d+p.s*dt);
      p.maxSpeed=Math.max(p.maxSpeed,p.s*3.6);
      if(t.label==='Mud bog')p.mud+=p.d-crossed;
      if(t.label==='Creek crossing')p.creek+=p.d-crossed;
      if(off)p.offroad+=p.d-crossed;
      const jump=con.jump&&!p.lastJump;
      p.lastJump=con.jump;
      if(p.z<=0&&p.s>(isJumpHill(p.d)?4.4:6.2)&&(jump||(p.s>15&&humps.some(x=>crossed<x&&x<=p.d)))){
        p.vy=(isJumpHill(p.d)?6.2:3.6)*suspension;
        p.z=.035;p.jumps++;
      }
      if(p.z>0||p.vy>0){p.z=Math.max(0,p.z+p.vy*dt);p.vy-=dt*9.8;if(p.z===0)p.vy=0;}
      p.spin+=p.s*dt*1.65;
    }
    function drawSky(horizon){
      const g=ctx.createLinearGradient(0,0,0,horizon);
      if(run===2){g.addColorStop(0,'#544688');g.addColorStop(1,'#ffa97f');}
      else if(run===3){g.addColorStop(0,'#34496c');g.addColorStop(1,'#a7bbd1');}
      else {g.addColorStop(0,'#3d9de1');g.addColorStop(1,'#c2f6f2');}
      fillRect(0,0,w,h,g);
      ellipse(w*(run===2?.72:.79),h*.137,h*.061,h*.061,run===3?'#eaf7ff':'#fff0a5');
      for(let j=0;j<6;j++){
        const x=(w*(.02+j*.21)-(p.d*.15)%(w*1.3)+w*1.3)%(w*1.3)-w*.13;
        const y=h*(.12+noise(j,4)*.11),n=.62+noise(j,9);
        ellipse(x,y,w*.033*n,h*.014*n,'rgba(255,255,255,.44)');ellipse(x+w*.022*n,y-h*.009,w*.025*n,h*.018*n,'rgba(255,255,255,.37)');
      }
      for(let layer=0;layer<3;layer++){
        const width=w/9, base=horizon+(layer-1)*h*.025, pts=[0,horizon+h*.08];
        for(let i=-1;i<=10;i++){
          const x=i*width;pts.push(x,base-(h*.028+noise(i+3,layer+35)*h*.10)*(1-layer*.11));
        }
        pts.push(w,horizon+h*.08);poly(pts,['#63869a','#537f78','#365a60'][layer]);
      }
      fillRect(0,horizon,w,Math.max(0,h-horizon),'#628052');
    }
    function tree(x,y,s,i){
      if(s<1.2||x<-70||x>w+70||y>h+80)return;
      s=Math.min(s,87);
      if(terrain(i).label==='Rocky off-road'&&noise(i,8)>.34){
        poly([x-s*.54,y,x-s*.28,y-s*.35,x+s*.18,y-s*.48,x+s*.62,y-s*.12,x+s*.38,y],'#676c5d');
        poly([x-s*.28,y-s*.35,x+s*.18,y-s*.48,x+s*.4,y-s*.29,x+s*.05,y-s*.29],'#a7a492');
        return;
      }
      fillRect(x-s*.062,y-s*.41,s*.124,s*.47,'#4f3d32');
      for(let j=0;j<3;j++){
        const yy=y-s*(.15+j*.21), tw=s*(.29-j*.05);
        poly([x-tw,yy,x+s*.02,yy-s*.56,x+tw,yy],['#294f46','#31665c','#438172'][j]);
        poly([x-tw,yy,x+s*.02,yy-s*.56,x+s*.025,yy],'rgba(16,48,31,.25)');
      }
    }
    function flags(x,y,s,finish){
      if(y>h+30||s<5)return;
      line(x-s,y,x-s,y-s*.75,'#27393b',Math.max(1.2,s*.065));
      line(x+s,y,x+s,y-s*.75,'#27393b',Math.max(1.2,s*.065));
      fillRect(x-s,y-s*.76,s*2,s*.24,finish?'#eff4e5':'#e25a31');
      if(finish){for(let i=0;i<8;i++)for(let j=0;j<2;j++) if((i+j)%2===0)fillRect(x-s+i*s/4,y-s*.76+j*s*.12,s/4,s*.12,'#1a2028');}
      else if(s>22)txt('TRAIL',x,y-s*.64,'#fff',Math.max(8,s*.115),'center');
    }
    function road(){
      const horizon=h*.37, focal=h*.91, cameraD=p.d-6.2, playerHeight=terrainHeight(p.d)+2.55+p.z*.52;
      const playerX=bend(p.d,run)+p.x;
      drawSky(horizon);
      function projection(d){
        const k=focal/Math.max(.65,d-cameraD);
        return {x:w*.5+(bend(d,run)-playerX)*k,y:horizon+(playerHeight-terrainHeight(d))*k,hw:roadHalf(d)*k,k};
      }
      let occlusion=Infinity;
      const strips=[];
      for(let d=Math.floor(cameraD)+1;d<=p.d+132;d+=2.5){
        const near=projection(d),far=projection(d+2.5);
        if(far.y>=occlusion||near.y<=far.y)continue;
        strips.push({d,near,far,clip:occlusion});
        occlusion=far.y;
      }
      for(let i=strips.length-1;i>=0;i--){
        const {d,near:n,far:f,clip}=strips[i],t=terrain(d);
        const bottom=Math.min(n.y+1.4,clip+1.4,h+2);
        if(bottom<f.y)continue;
        const lerp=cap((bottom-f.y)/Math.max(1,n.y-f.y),0,1);
        const bx=mix(f.x,n.x,lerp), bh=mix(f.hw,n.hw,lerp);
        const corners=(a,b)=>[f.x+f.hw*a,f.y,f.x+f.hw*b,f.y,bx+bh*b,bottom,bx+bh*a,bottom];
        const stripe=Math.floor(d/5)%2,seed=Math.floor(d);
        fillRect(0,f.y,w,bottom-f.y,stripe?'#6b874e':'#617f4e');
        poly(corners(-1.1,1.1),t.label==='Creek crossing'?'#8c9c75':'#735937');
        poly(corners(-1,1),stripe?t.stripe:t.base);
        if(t.label==='Creek crossing'){
          if(f.k>4)for(let k=0;k<4;k++){
           const x1=mix(f.x-f.hw*.9,f.x+f.hw*.7,noise(seed,k+1)),y1=mix(f.y,bottom,noise(seed,k+7)*.82);
           line(x1,y1,x1+f.hw*(.04+noise(seed,k+22)*.16),y1+.4,'rgba(216,255,247,.44)',.65+f.k*.035);
          }
        }else{
          poly(corners(-.58,-.38),'rgba(46,29,25,.16)');poly(corners(.39,.60),'rgba(46,29,25,.16)');
          if(f.k>4){
           const mud=t.label==='Mud bog',rock=t.label==='Rocky off-road';
           for(let j=0;j<12;j++){
            const pos=noise(seed,j+21)*1.9-.95,sy=mix(f.y,bottom,.15+noise(seed,j+50)*.75);
            const os=Math.min(5,.38+f.k*(rock?.095:.055))*noise(seed,j+71);
            ellipse(f.x+f.hw*pos,sy,os*1.5,os*.45,j%3===0?'rgba(239,202,154,.42)':mud?'rgba(46,29,24,.37)':'rgba(59,44,29,.47)');
           }
           if(mud&&stripe)poly(corners(-.41,-.25),'rgba(177,125,96,.44)');
          }
        }
      }
      const decorations=[];
      for(let d=Math.ceil((p.d-4)/6)*6;d<p.d+100;d+=6){
        if(d<0)continue;
        const pr=projection(d), d2=projection(d+2.5);
        if(d2.y>pr.y+3)continue;
        for(let side of [-1,1]) if(noise(d,side+22)>.21)decorations.push({pr,x:pr.x+side*pr.hw*(1.29+noise(d,side+6)*.88),d});
      }
      for(const f of [LENGTH, 16])if(f>cameraD+.9&&f<cameraD+134){const pr=projection(f);decorations.push({pr,d:f,flag:true});}
      decorations.sort((a,b)=>b.d-a.d);
      for(const a of decorations){if(a.flag)flags(a.pr.x,a.pr.y,a.pr.hw,a.d===LENGTH);else tree(a.x,a.pr.y,a.pr.k*(1.9+noise(a.d,7)*2.8),a.d);}
      return horizon;
    }
    function wheel(x,y,r,wide){
      ellipse(x,y,r*wide,r,'#10171d');ellipse(x-r*.04,y,r*wide*.83,r*.89,'#2c3946');
      for(let i=0;i<10;i++){
       const a=i*Math.PI/5+p.spin*.33,rx=Math.cos(a)*r,ry=Math.sin(a)*r;
       line(x+rx*wide*.83,y+ry*.85,x+rx*wide*.98,y+ry*.96,i%2?'#687482':'#3f4d58',Math.max(.72,r*.08));
      }
      ellipse(x,y,r*wide*.73,r*.71,'#74858e');
      ellipse(x,y,r*wide*.56,r*.55,'#1c3240');
      for(let i=0;i<5;i++){const a=p.spin+i*Math.PI*2/5;line(x,y,x+Math.cos(a)*r*wide*.49,y+Math.sin(a)*r*.50,'#a8b8bb',Math.max(.8,r*.08));}
      ellipse(x,y,r*.15,r*.17,'#f2d1ac');
    }
    function machine(){
      const scale=cap(h/370,.72,1.72);
      const ground=h*.831,bob=p.s>1?Math.sin(p.spin*2.3)*Math.min(3,p.s*.105):0;
      const x=w*.5,y=ground+bob-p.z*h*.139;
      ellipse(x,ground+15*scale,Math.max(8,scale*(bike?22:35)-p.z*4),Math.max(1.2,6-p.z),'rgba(18,21,24,.31)');
      ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.rotate(p.heading*.115);
      const rubberY=12;
      if(bike){
        const steer=p.heading*11;
        wheel(steer*.95,-16,14,.52);wheel(0,rubberY,18,.56);
        line(steer,-17,5,-4,'#c5d4d6',3);line(-4,-17,-6,3,'#c5d4d6',3);
        poly([-15,-14,7,-20,16,-13,12,4,-12,5,-20,-2],color);
        poly([-15,-13,7,-19,16,-13,7,-9,-11,-7,-20,-2],'rgba(249,250,255,.40)');
        const metal=ctx.createLinearGradient(-14,-15,16,4);
        metal.addColorStop(0,'#d5e3e5');metal.addColorStop(.36,'#71808c');metal.addColorStop(.65,'#2e3945');metal.addColorStop(1,'#a4b3b9');
        poly([-12,-8,11,-9,10,-1,-6,2],'#263342');
        poly([7,-12,17,-13,17,-3,10,0,8,-3],metal);
        ellipse(16,-5,3,2.1,'#25313a');
        fillRect(-11,1,20,3,'#c04931');fillRect(-8,1,14,1.1,'#ffb16e');
        line(-12,-8,-9,7,'#637e89',1.4);line(6,-10,8,8,'#556978',1.3);
        line(-18+steer,-30,16+steer,-30,'#25303a',4);
        line(steer,-30,3,-12,'#879a9f',2.5);
        poly([-4,-31,4,-31,8,-23,-7,-23],color);
      }else{
        wheel(-20+p.heading*5,-13,10,.71);wheel(20+p.heading*5,-13,10,.71);
        wheel(-24,10,14,.66);wheel(24,10,14,.66);
        line(-25,5,25,5,'#425666',5);
        poly([-27,-1,-18,-16,14,-17,28,-2,23,6,-23,6],color);
        poly([-24,-1,-17,-13,14,-15,27,-2,18,-2,-17,1],'rgba(255,255,255,.28)');
        fillRect(-17,1,6,4,'#ff754e');fillRect(11,1,6,4,'#ff754e');
        if(side){line(-18,-10,-15,-30,'#1b2630',3);line(17,-10,14,-30,'#1b2630',3);line(-15,-30,14,-30,'#1b2630',3);}
        else {line(-14,-25,14,-25,'#1b2630',3.5);poly([-11,-8,8,-9,12,-2,-10,1],'#26313e');}
      }
      ctx.restore();
      if(p.s>3&&p.z<.14){
        const tt=terrain(p.d);
        const splashing=tt.label==='Creek crossing', mud=tt.label==='Mud bog';
        for(let i=0;i<(splashing?17:8);i++){
          const seed=Math.floor(p.spin*8), q=noise(seed-i,6), rr=noise(seed-i,4), side=i%2?1:-1;
          const px=x+side*(12+rr*p.s*.58)*scale,py=ground+(20-q*(splashing?43:18))*scale;
          ellipse(px,py,1+rr*(splashing?3.4:1.9),.7+q*1.5,splashing?'rgba(188,245,248,.72)':mud?'rgba(114,69,48,.74)':'rgba(225,173,113,.45)');
        }
      }
    }
    function hud(){
      const state=status(),compact=w<440;
      const left=12, right=w-12;
      fillRect(left,11,compact?132:156,45,'rgba(13,26,41,.85)');
      txt(state.speed+' km/h',left+9,24,'#fff',compact?14:16);
      txt(state.terrain+(state.airborne?'  •  AIR!':state.offroad?'  •  OFF TRAIL':''),left+9,43,state.offroad?'#ffe69d':'#b9f8c7',compact?9:10);
      const sw=compact?94:124;
      fillRect(right-sw,11,sw,45,'rgba(13,26,41,.85)');
      txt('RUN '+run+'   '+state.progress+'%',right-8,24,'#fff',compact?11:13,'right');
      fillRect(right-sw+8,41,sw-16,5,'#4b6173');
      fillRect(right-sw+8,41,(sw-16)*state.progress/100,5,'#77ef90');
      if(p.d===0){
        const title='Hold gas to start';
        const hw=Math.min(w*.82,250);
        fillRect((w-hw)/2,h*.45-23,hw,52,'rgba(11,24,36,.89)');
        txt(title,w/2,h*.45-6,'#fff',compact?16:18,'center');
        txt('Use steering, brake, and jump.',w/2,h*.45+15,'#bdfff1',compact?10:12,'center');
      }
      const next=segments.find(t=>t.at>p.d&&t.at-p.d<36);
      if(next&&p.d>0&&next.at<LENGTH){
        fillRect(w/2-92,h*.63,184,25,'rgba(21,37,41,.78)');
        txt('AHEAD: '+next.label.toUpperCase(),w/2,h*.63+12,'#ffeea5',compact?10:11,'center');
      }
      if(finished){
        fillRect(w*.1,h*.35,w*.8,h*.19,'rgba(12,26,39,.90)');
        txt('TEST DRIVE COMPLETE',w/2,h*.41,'#a0ffa5',compact?18:24,'center');
        txt(state.time+' s  •  '+state.jumps+' jump'+(state.jumps===1?'':'s'),w/2,h*.49,'#fff',compact?12:15,'center');
      }
    }
    function render(){
      visualViewport();road();machine();hud();
    }
    function finish(){
      if(finished)return;
      finished=true;
      removeInputs();
      render();
      if(typeof opts.onFinish==='function')opts.onFinish({...status(),terrain:'Finish',maxSpeed:Math.round(p.maxSpeed),mudDistance:Math.round(p.mud),creekDistance:Math.round(p.creek),offroadDistance:Math.round(p.offroad)});
    }
    function frame(t){
      if(dead||finished)return;
      const dt=last?cap((t-last)/1000,0,.062):0;last=t;
      if(!document.hidden&&dt){for(let i=0;i<2;i++)step(dt/2);}
      if(p.d>=LENGTH){finish();return;}
      render();
      if(typeof opts.onStatus==='function'&&Math.floor(t/330)!==signal){signal=Math.floor(t/330);opts.onStatus(status());}
      if(!dead&&!finished)raf=window.requestAnimationFrame(frame);
    }
    function destroy(){
      if(dead)return;
      dead=true;
      window.cancelAnimationFrame(raf);
      removeInputs();
    }
    render();raf=window.requestAnimationFrame(frame);
    return {destroy,control:(key,pressed)=>{if(!dead&&!finished)keys.direct(key,pressed);},status};
  }
  window.EmeryTrack=Object.freeze({start});
}());

