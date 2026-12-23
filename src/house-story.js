import {evening} from './house-chapters-evening.js';
import {blackout} from './house-chapters-blackout.js';
import {intrusion} from './house-chapters-intrusion.js';

// Checkpoints store discovery flags. Rebuild the notebook from them so
// an older save has the same readable entries as a fresh playthrough.
const clues={
  invoice:['Чужая квитанция','Из подкладки выпал розовый клочок. «Дубликат квартирного ключа, 2 шт. Заказчик В. П. Четверг». Вчера я сушил куртку в общем коридоре.'],
  voicemail:['Обратный звонок','В трубке тихо играет заставка местных новостей. Через секунду я слышу, как повторяю своё «алло». Кто-то держит второй телефон у микрофона.'],
  cut:['Свежий срез','У петли висит оборванный провод. На изоляции два одинаковых надреза. Я видел такие следы у себя на складе после кражи.'],
  ledger:['Журнал дежурств','Вместо графика уборки на развороте моя фамилия. Слева записано, когда я ухожу, справа — когда возвращаюсь. Два разных почерка.']
};
export function notebook(s){
  const notes=Object.keys(clues).filter(key=>s.flags[key]).map(key=>clues[key]);
  const items=s.items.filter(item=>!notes.some(([name])=>name===item));
  return {items,notes};
}

// Keep only serializable facts on the game state. Recreate the action
// closures on load without replaying a line, an SMS or a visitor's entrance.
export function createStory(s,api){
  const {tell,cue,sms,dialog,save,hold,place}=api;
  const f=s.flags,scenes=new Map();
  const value=x=>typeof x==='function'?x():x;
  const has=name=>s.items.includes(name);
  function add(name){
    if(!has(name))s.items.push(name);
  }
  function remove(name){
    const at=s.items.indexOf(name);
    if(at!==-1)s.items.splice(at,1);
  }
  function go(id,checkpoint=true){
    const scene=scenes.get(id);
    if(!scene)throw new Error('Нет сцены '+id);
    s.chapter=scene.chapter;
    s.stage=id;s.elapsed=0;
    scene.enter?.();
    if(checkpoint)save();
  }
  function task(label,seconds,done){
    const stage=s.stage;
    hold(label,seconds,()=>{if(s.stage===stage)done();});
  }
  function evidence(key){
    const [name,text]=clues[key];
    f[key]=true;
    add(name);
    // Keep the safe retry point during the break-in and the chase.
    if(!f.threat)save();
    dialog(name,text,[['Записать в блокнот',()=>{}]]);
  }
  function chapter(chapter){
    return (id,goal,actions={},tick,enter,phone={})=>{
      if(scenes.has(id))throw new Error('Двойная сцена '+id);
      scenes.set(id,{chapter,goal,actions,tick,enter,phone});
    };
  }
  const context={...api,s,f,chapter,go,add,remove,has,task,evidence};
  evening(context);
  blackout(context);
  intrusion(context);

  function init(resuming){
    if(resuming && scenes.has(s.stage))return;
    s.freeDoors=['bath'];
    add('Ключи');add('Продукты');
    place([0,9,7.66]);
    tell('Пятница, 24 декабря 2004 года. Восемь часов на складе, два в автобусе. До понедельника я дома.',8);
    go('home');
  }
  function actions(){
    const a={...value(scenes.get(s.stage)?.actions)};
    if(f.atHome){
      a.light=[s.lights?'Погасить свет':'Включить свет',()=>{
        s.lights=!s.lights;cue('switch');
      }];
      if(!f.invoice && f.coat)a.coat=['Проверить карманы',()=>{
        evidence('invoice');
      }];
    }
    if(f.panel && !f.cut && !s.hunt)a.panel??=['Проверить щиток',()=>{
      evidence('cut');
    }];
    if(!f.ledger && s.doors.store)a.archive=['Заглянуть в журнал',()=>{
      evidence('ledger');
    }];
    return a;
  }
  function targets(){
    const result={};
    for(const [id,action] of Object.entries(actions()))if(action)result[id]=action[0];
    return result;
  }
  function use(id){
    if(!s.busy)actions()[id]?.[1]();
  }
  function phone(id){
    const response=scenes.get(s.stage)?.phone[id];
    if(response){response();return;}
    if(id==='unknown' && f.unknown){
      if(f.voicemail){tell('Номер больше не обслуживается.');return;}
      cue('breath');evidence('voicemail');
      return;
    }
    if(id==='police' && f.threat){
      if(f.reported){tell('Дежурный уже принял вызов.');return;}
      f.reported=true;cue('phone');
      dialog('Дежурная часть','— В дверь ломятся. Сосновка, улица Лесная, восемь. Второй подъезд, пятый этаж.\n— Наряд выехал. Не открывайте, даже если за дверью скажут, что это мы.',[['Положить трубку',()=>{}]]);
      return;
    }
    if(id==='reply' && f.invited && !f.replied){
      f.replied=true;sms('Сергей','Антон, я дома. На складе завтра за меня не расписывайся, отлежусь.');
      return;
    }
    tell(id==='anton'?'Длинные гудки. Антон ещё в рейсе.':
      id==='police'?'Что я им скажу?':'Пока отвечать некому.');
  }
  function objective(){return value(scenes.get(s.stage)?.goal)??'';}
  function update(dt){scenes.get(s.stage)?.tick?.(dt);}
  return {init,targets,objective,phone,update,use,hasStage:id=>scenes.has(id)};
}
