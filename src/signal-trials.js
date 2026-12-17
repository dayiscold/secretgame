// A scan captures one sample if someone moved between the sensors and
// everyone inside the beam stopped in time. Keep completed samples on a miss.
const walkTime=4, cycle=6;
export function createScanner(saved) {
  let samples=0, time=0, moved=false, missed=false, outside=false;
  function sync(state) {
    samples=[1,2].includes(state?.samples)?state.samples:0;
    time=Number.isFinite(state?.time) && state.time>=0 && state.time<cycle?state.time:0;
    moved=state?.moved===true;
    missed=state?.missed===true;
    outside=state?.outside===true;
  }
  sync(saved);
  return {
    sync,
    get samples(){return samples;},
    get complete(){return samples===2;},
    get scanning(){return !this.complete && time>=walkTime;},
    get label(){
      if(this.complete)return 'Сигнал собран. Примите его на датчике';
      if(outside)return 'Вернитесь в зону датчиков у кабинета';
      const instruction=this.scanning
        ? missed?'Помеха! Повтор через':'Замрите без света'
        :'Идите без фонаря';
      return instruction+' · '+Math.ceil((this.scanning?cycle:walkTime)-time)+' с · '+samples+'/2';
    },
    update(dt,players,play){
      if(this.complete || !Number.isFinite(dt) || dt<=0)return;
      outside=!players.length;
      if(outside){time=0;moved=missed=false;return;}
      const before=time;
      time+=dt;
      if(before<walkTime && players.some(p=>p.moving && !p.flashlight))moved=true;
      if(before<walkTime && this.scanning)play('relay');
      if(time>walkTime+.4 && !missed && players.some(p=>p.moving || p.flashlight)){
        missed=true;
        play('arc');
      }
      if(time>=cycle){
        if(moved && !missed){samples++;play('click');}
        time=0;
        moved=missed=false;
      }
    },
    serialize:()=>({samples,time,moved,missed,outside}),
  };
}

// Each press flips a cross. Storing the parity of presses also gives a
// guaranteed next move for the hint, even after an arbitrary detour.
const crosses=[0b000001011,0b000010111,0b000100110,
               0b001011001,0b010111010,0b100110100,
               0b011001000,0b111010000,0b110100000];
export const initialContacts=(1<<0)|(1<<5)|(1<<7);
export function contactsFrom(state){
  return Number.isInteger(state?.contacts) && state.contacts>0 && state.contacts<512
    ?state.contacts:initialContacts;
}
export function lamps(contacts){
  return crosses.reduce((mask,cross,i)=>contacts & (1<<i)?mask^cross:mask,0);
}
export function gridRecord(contacts,hint){
  const mask=lamps(contacts);
  const next=crosses.findIndex((_,i)=>contacts & (1<<i));
  return {
    title:'Развязка · 418',
    lines:['Погасите все лампы. Кнопка меняет свой свет и свет соседей по вертикали и горизонтали.',
      ...(hint?['Инженер отметил контакт № '+(next+1)+'.']:[])],
    gridMask:mask,
    options:[...crosses.map((_,i)=>({label:String(i+1),value:i})),
      {label:'Сначала',value:'reset'},{label:'Подсказка',value:'hint'}],
  };
}
