// The recording follows the north corridor. Each splice sits opposite a door.
export const splices=[{x:24.5,room:'503'},{x:34.5,room:'502'},{x:45.5,room:'501'}];
const corridorZ=17.25;
const copy=(x,moving)=>({x,y:7.2,z:corridorZ,floor:5,yaw:Math.PI/2,moving});
const clamp=n=>Math.min(1,Math.max(0,n));
const nearTrack=p=>!p.hidden && !p.protected && Math.abs(p.y-7.2)<.25 &&
  p.z>=16 && p.z<=18.5 && p.x>=13 && p.x<=48;

export function createNightRounds(saved,{world,audio,ui}){
  let mark=0, exposure=0, x=11, status='approach', breath=0, foot=0, clock=0, frightDelay=0;
  const desk=world.targets.find(t=>t.type==='hide' && t.floor===4 && world.roomAt?.(t)==='403');
  function restore(state){
    mark=Number.isInteger(state?.mark) && state.mark>=0 && state.mark<=3?state.mark:0;
    x=Number.isFinite(state?.x)?Math.max(11,Math.min(46,state.x)):11;
    exposure=Number.isFinite(state?.exposure)?clamp(state.exposure):0;
    status=state?.status??'approach';
    breath=Number.isFinite(state?.breath)?Math.max(0,Math.min(3.5,state.breath)):0;
    clock=Number.isFinite(state?.clock)?Math.max(0,Math.min(10,state.clock)):0;
  }
  restore(saved);
  const watchedBy=p=>{
    const dx=x-p.x,dz=corridorZ-p.z;
    return dx<0 && -(dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))>.82*Math.hypot(dx,dz) &&
      Math.abs(p.pitch??0)<.58;
  };
  function rewind(dt,players){
    if(mark===splices.length)return;
    const people=players.filter(nearTrack);
    if(!people.length){status='approach';exposure=0;return;}
    const goal=splices[mark].x;
    const closest=people.reduce((a,b)=>Math.abs(a.x-goal)<Math.abs(b.x-goal)?a:b);
    const watching=people.some(watchedBy);
    const onMark=Math.abs(closest.x-goal)<1.65;
    breath=Math.max(0,breath-dt);
    frightDelay=Math.max(0,frightDelay-dt);
    foot-=dt;
    // In co-op one person can watch while another walks to the splice.
    if(!watching && breath<=0){
      x+=dt*(4.9+mark*.55);
      if(foot<=0){audio.play('stalk',copy(x,true),5,5);foot=.4;}
      if(x>=Math.min(goal,closest.x)-1.05){
        audio.play('lunge',copy(x,true),5,5);
        if(!frightDelay){ui.shock?.(5);frightDelay=20;}
        x=Math.max(11,Math.min(goal,closest.x)-7);
        breath=3.5;status='lost';exposure=0;
        return;
      }
    }
    if(!watching){exposure=0;if(status!=='lost')status='turn';return;}
    if(!onMark){status=closest.x>goal?'back':'walk';exposure=0;return;}
    status='focus';
    exposure=Math.min(1,exposure+dt);
    if(exposure<1)return;
    audio.play('relay',copy(goal,false),5);
    mark++;exposure=0;
    // A cut in the film leaves it closer at each splice.
    x=goal-3.4;breath=1.6;
    status='walk';
    audio.play(mark===3?'metal':'breath',copy(x,false),5);
    ui.checkpoint();
  }
  function inspector(){
    if(!clock)return null;
    const walk=clamp((clock-1)/3.7)-clamp((clock-7.5)/2.5);
    const stoop=clamp((clock-4.7)/.85)-clamp((clock-6.75)/.75);
    const turn=clamp((clock-7.2)/.8);
    return {floor:4,x:40+walk*1.5,y:3.6,z:15.35-walk*7.82,
      yaw:Math.PI-.17+turn*Math.PI,moving:walk>0 && walk<1,stoop};
  }
  function inspection(dt,players){
    const underDesk=players.some(p=>p.hidden && !p.protected &&
      Math.abs(p.y-3.6)<.25 && world.roomAt?.(p)==='403' &&
      (!desk || Math.hypot(p.x-desk.x,p.z-desk.z)<3.1));
    if(!underDesk){
      if(clock>0)audio.play('knock',inspector(),4);
      clock=0;return false;
    }
    const before=clock;
    clock=Math.min(10,clock+dt);
    for(const [at,sound] of [[0,'door'],[1.1,'stalk'],[2.2,'stalk'],[3.2,'stalk'],[4.2,'stalk'],
      [5,'breath'],[6.4,'whisper'],[7.7,'stalk'],[8.6,'stalk'],[9.5,'stalk']]){
      if(before<=at && clock>at)audio.play(sound,inspector(),4,4);
    }
    return clock>=10;
  }
  return {
    restore,rewind,inspection,inspector,
    get mark(){return mark;},
    get ready(){return mark===splices.length;},
    get copy(){return this.ready?null:copy(x,status==='turn' && breath<=0);},
    get room(){return splices[mark]?.room??'501';},
    get instruction(){
      if(this.ready)return 'Заберите плёнку из приёмника';
      const progress=' · '+(mark+1)+'/3';
      switch(status){
        case 'approach':return 'Выйдите в коридор. Смотрите в сторону 504';
        case 'turn':case 'lost':return 'Остановите копию взглядом. Смотрите вдоль коридора к 504';
        case 'focus':return 'Не отводите взгляд · '+Math.floor(exposure*100)+'%';
        case 'back':return 'Вы прошли метку. Вернитесь к светлой полосе'+progress;
        default:return 'Пятитесь к светлой полосе у двери'+progress;
      }
    },
    get inspectionLabel(){return clock?'Не выходите. Обходчик всё ещё здесь…':'Спрячьтесь под столом рядом со шкафом';},
    snapshot:()=>({x,mark,exposure,status,clock,breath}),
  };
}
