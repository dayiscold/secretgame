function poses(players,world){
  return players.flatMap(({id,name,player})=>{
    if(!player || ![player.x,player.y,player.z,player.yaw,player.pitch].every(Number.isFinite) ||
       Math.abs(player.x)>150 || Math.abs(player.z)>150 || player.y<-.5 || player.y>8)return [];
    return [{
      id,name,x:player.x,y:player.y,z:player.z,yaw:player.yaw,pitch:Math.max(-1.45,Math.min(1.45,player.pitch)),
      floor:world.floorAt(player.y),crouch:player.crouch===true,moving:player.moving===true,running:player.running===true,
      hidden:player.hidden===true,flashlight:player.flashlight===true,
    }];
  });
}

export function createLanSession(connection,world,ui){
  const {id,host,code}=connection;
  const events=[], pending=new Map(), cooldown=new Map();
  let actor=null, serial=0, ending=null, game=null;
  let shared=connection.initial.world, members=connection.initial.players, roster=poses(members,world);
  let seen=shared?.serial??0;
  let appliedOffice=null;
  function emit(kind,data,recipient){
    events.push({serial:++serial,kind,data,recipient});
    if(events.length>24)events.shift();
  }
  function route(kind,record,callback){
    if(!actor){ui[kind](record,callback);return;}
    const requestId=serial+1;
    if(callback)pending.set(actor,{requestId,callback});
    emit(kind,{record,requestId:callback?requestId:null},actor);
  }
  function apply(state,instant=false){
    if(!state)return;
    shared=state;
    const officeKey=JSON.stringify(state.office);
    if(officeKey!==appliedOffice){world.sync(state.office,instant);appliedOffice=officeKey;}
    game.syncState(state.game);
    for(const entry of state.events??[]){
      if(entry.serial<=seen || entry.recipient && entry.recipient!==id)continue;
      const {kind,data}=entry;
      if(kind==='sound')game.spatial(data.event,data.point,data.floor,data.variant);
      if(kind==='notify')ui.notify(data);
      if(kind==='caught'){ui.caught(data?.face,data?.reason);continue;}
      if(kind==='shock'){ui.shock?.(data.floor);continue;}
      if(kind==='read' || kind==='choose' || kind==='code'){
        const answer=data.requestId==null?undefined:value=>connection.send({type:'answer',requestId:data.requestId,value:value??null});
        ui[kind](data.record,answer);
      }
    }
    seen=state.serial;
    if(state.ending && !ending){
      ending=state.ending;
      ui.end(ending.title,ending.text);
    }
  }
  function act({id:sender,action}){
    if(ending)return;
    const peer=roster.find(entry=>entry.id===sender);
    if(!peer || Date.now()<(cooldown.get(sender)??0))return;
    if(action.type==='hide'){
      const target=world.targets[action.target];
      if(Number.isInteger(action.target) && target?.type==='hide' && canReach(peer,target)){
        pending.delete(sender);
        game.witnessHide({...peer,flashlight:peer.flashlight || action.lit===true});
      }
      return;
    }
    if(peer.hidden)return;
    actor=sender;
    try {
      if(action.type==='answer'){
        const reply=pending.get(sender);
        const value=action.value;
        if(reply?.requestId!==action.requestId ||
           !(value===null || Number.isInteger(value) || typeof value==='string' && value.length<=100))return;
        pending.delete(sender);
        reply.callback(value);
        return;
      }
      if(action.type!=='interact' || !Number.isInteger(action.target))return;
      const target=world.targets[action.target];
      if(!target || target.type==='hide' || target.type==='lift' || target.type==='charger' ||
         !canReach(peer,target))return;
      pending.delete(sender);
      game.interact(target,peer);
    } finally {actor=null;}
  }
  function canReach(peer,target){
    return target.floor===peer.floor && Math.hypot(peer.x-target.x,peer.y+1-target.y,peer.z-target.z)<=2.9 &&
      world.visibleTarget(peer,target);
  }
  return {
    host,id,code,
    get players(){return roster;},
    get size(){return members.length;},
    get members(){return members.map(({id,name})=>({id,name}));},
    get peers(){return roster.filter(peer=>peer.id!==id).map(peer=>({
      ...peer,protected:Date.now()<(cooldown.get(peer.id)??0),
    }));},
    get protected(){return Date.now()<(cooldown.get(id)??0);},
    get ended(){return Boolean(ending);},
    start(instance,localPose){
      game=instance;
      if(!host)apply(shared,true);
      connection.start(()=>{
        const player=localPose();
        if(!host)return {player};
        return {player,world:{office:world.networkState(),game:game.networkState(),serial,events,ending}};
      },(response,ack)=>{
        members=response.players;
        roster=poses(members,world);
        ui.status();
        if(host){
          const current=new Set(response.players.map(peer=>peer.id));
          for(const sender of pending.keys())if(!current.has(sender))pending.delete(sender);
          for(const sender of cooldown.keys())if(!current.has(sender))cooldown.delete(sender);
          for(const entry of response.actions){
            if(entry.cursor>ack){act(entry);ack=entry.cursor;}
          }
          ui.networkTick();
        }else apply(response.world,appliedOffice===null);
        return ack;
      },ui.disconnected,ui.status);
    },
    syncMonsters(dt){if(!host)game.syncMonsters(shared?.game,dt);},
    interact(target){
      if(host){
        game.interact(target,undefined,id);
      }else if(target?.type==='hide'){
        connection.send({type:'hide',target:world.targets.indexOf(target),lit:game.flashlight});
        game.interact(target);
      }else if(!target || target.type==='charger' || target.type==='panel' && game.power){
        game.interact(target);
      }else connection.send({type:'interact',target:world.targets.indexOf(target)});
    },
    gameplayUi:{
      checkpoint(){},
      notify(message){if(actor)emit('notify',message,actor);else ui.notify(message);},
      read:(record,callback)=>route('read',record,callback),
      choose:(record,callback)=>route('choose',record,callback),
      code:(record,callback)=>route('code',record,callback),
      glimpse:ui.glimpse,
      ambush:ui.ambush,
      shock(floor){if(actor)emit('shock',{floor},actor);else ui.shock?.(floor);},
      spatial:(event,point,floor,variant)=>emit('sound',{event,point,floor,variant}),
      caught(recipient,face,reason){
        cooldown.set(recipient,Date.now()+6500);
        pending.delete(recipient);
        if(recipient===id)ui.caught(face,reason);
        else emit('caught',{face,reason},recipient);
      },
      end(title,text){ending={title,text};ui.end(title,text);},
    },
    close:connection.close,
  };
}
