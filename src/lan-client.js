const pollInterval = 120;
const requestTimeout = 4000;

async function request(path, data, keepalive = false) {
  const response = await fetch('./lan/' + path, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify(data), signal:AbortSignal.timeout(requestTimeout), keepalive,
  });
  if(!response.ok){
    const body = await response.json().catch(()=>null);
    throw Object.assign(new Error(body?.error || 'Сетевой сервер недоступен.'),{status:response.status});
  }
  return response.status===204 ? null : response.json();
}

export async function connectLan(kind, details) {
  const initial = await request(kind,details);
  const {code,id,token,hostId} = initial;
  const host = id===hostId;
  let timer, closed=false, seq=0, ack=0, lastContact=Date.now();
  const actions=[];
  return {
    code,id,host,initial,
    send(action){
      if(!closed && actions.length<32)actions.push({...action,seq:++seq});
    },
    start(snapshot, receive, disconnected, status){
      async function poll(){
        if(closed)return;
        const batch=actions.slice(0,8);
        const started=Date.now();
        let response;
        try {
          response = await request('update',{token,...snapshot(),...(host?{ack}:{actions:batch})});
        } catch(error) {
          if(closed)return;
          if(error.status>=400 && error.status<500 && error.status!==429 || Date.now()-lastContact>28000){
            closed=true;
            disconnected(error.status ? error.message : 'Связь с комнатой потеряна.');
            return;
          }
          status('Восстанавливаем связь…');
          timer=setTimeout(poll,650);
          return;
        }
        if(closed)return;
        lastContact=Date.now();
        actions.splice(0,batch.length);
        try {
          ack = receive(response,ack) ?? ack;
        } catch(error) {
          console.error(error);
          closed=true;
          disconnected('Не удалось синхронизировать комнату.');
          void request('leave',{token},true).catch(()=>{});
          return;
        }
        if(!closed)timer=setTimeout(poll,Math.max(0,pollInterval-(Date.now()-started)));
      }
      void poll();
    },
    close(){
      if(closed)return;
      closed=true;
      clearTimeout(timer);
      void request('leave',{token},true).catch(()=>{});
    },
  };
}
