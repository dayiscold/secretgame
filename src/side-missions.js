const sideMissionRecords = {
  echoConsole: {
    title: 'Мёртвая линия',
    lines: [
      'Сигналы восстановлены. После печати талона в трубку ответил дежурный. За его голосом слышался второй, который повторял каждое слово на мгновение раньше.',
    ],
  },
  circuitClock: {
    title: 'Незаписанная минута',
    lines: [
      'Часы остановились на 03:17. Между щелчками реле слышно, как инженер просит копию открыть выход. В остальных минутах вместо его просьбы звучит приказ запереть двери.',
    ],
  },
  memoryTerminal: {
    title: 'Снимок без отражения',
    lines: [
      'Архив принял снимок без подмены. Лишний пропуск принадлежал не сотруднику. В графе «владелец» стоял номер камеры, которая сделала снимок.',
    ],
  },
};

const option = (label,value) => ({label,value});
const channels = [
  {id:'a',label:'А',sound:'printer',text:'Шорох бумаги и треск печатающей головки.'},
  {id:'b',label:'Б',sound:'knock',text:'Три глухих удара в дверь.'},
  {id:'c',label:'В',sound:'ring',text:'Две пары коротких телефонных звонков.'},
];
const clockButtons = [
  {label:'Вперёд на 2 минуты',value:'forward2',change:2},
  {label:'Назад на 4 минуты',value:'back4',change:-4},
  {label:'Назад на 5 минут',value:'back5',change:-5},
];
const folder={item:'Папка',mark:'Круг',symbol:'○'};
const key={item:'Ключ',mark:'Треугольник',symbol:'△'};
const glass={item:'Стакан',mark:'Квадрат',symbol:'□'};
const badge={...folder,item:'Пропуск'};
const snapshots=[
  {caption:'Снимок А',slots:[folder,key,glass]},
  {caption:'Снимок Б',slots:[glass,key,badge]},
];

function echoMission(ask,play,complete) {
  function chooseClip(tape=[],feedback) {
    const remaining = channels.filter(channel=>!tape.includes(channel.id));
    ask([
      'Журнал: дежурный постучал, затем зазвонил телефон. Принтер выдал талон после звонка.',
      'Прослушайте каналы и вставьте фрагменты в порядке событий. Для каждого канала есть расшифровка.',
      'Заполнено гнёзд: '+tape.length+' из 3.',
      ...(feedback?[feedback]:[]),
    ],[
      ...channels.map(({label,id})=>option('Прослушать '+label,'listen-'+id)),
      ...remaining.map(({label,id})=>option('Вставить '+label,id)),
    ],value=>{
      const sample = channels.find(({id})=>value==='listen-'+id);
      if(sample){
        play(sample.sound);
        chooseClip(tape,'Канал '+sample.label+'. '+sample.text);
        return;
      }
      const next = [...tape,value];
      if(next.length<channels.length)chooseClip(next);
      else if(next.join('')==='bca')complete();
      else chooseClip([],'Порядок не совпал с журналом. Гнёзда снова свободны.');
    });
  }
  chooseClip();
}

function clockMission(ask,play,complete) {
  function setTime(minute=24,buttons=clockButtons,feedback) {
    ask([
      'Верните часы на 03:17. Каждая кнопка срабатывает один раз за цикл.',
      'Реле сбрасывает часы, если стрелка остановится в 03:19, 03:20 или 03:21. Эти отметки можно перепрыгнуть.',
      'На часах 03:'+minute+'.',
      ...(feedback?[feedback]:[]),
    ],buttons,value=>{
      const {change} = buttons.find(button=>button.value===value);
      const next = minute+change;
      const remaining = buttons.filter(button=>button.value!==value);
      if(next===17)complete();
      else if(next>=19 && next<=21 || !remaining.length){
        play('relay');
        setTime(24,clockButtons,'Реле сработало. Цикл начался заново.');
      }else{
        play('click');
        setTime(next,remaining);
      }
    });
  }
  setTime();
}

function memoryMission(ask,play,complete) {
  function compare(feedback) {
    ask([
      'Второй снимок зеркальный, но один предмет действительно подменён. Какой лишний предмет появился на снимке Б?',
      ...(feedback?[feedback]:[]),
    ],[
      option('Стакан','glass'),option('Ключ','key'),option('Пропуск','badge'),
    ],value=>{
      if(value!=='badge'){
        compare('Этот предмет есть на обоих снимках. Сравните предметы возле одинаковых знаков.');
        return;
      }
      ask([
        'Укажите исходное место подмены на снимке А, чтобы вернуть пропуск в архив.',
      ],[
        option('Слева','left'),option('В центре','center'),option('Справа','right'),
      ],position=>{
        if(position==='left')complete();
        else compare('Камера пометила другой участок. Сверьте положение знака на снимке А.');
      },snapshots);
    },snapshots);
  }
  ask(['Камера сохранила два снимка одного стола. Сначала проявите снимок А.'],[option('Проявить снимок А','snapshot-a')],()=>{
    play('click');
    ask(['Теперь проявите снимок Б.'],[option('Проявить снимок Б','snapshot-b')],()=>{
      play('click');
      compare();
    },snapshots.slice(0,1));
  });
}

const missions = {echoConsole:echoMission,circuitClock:clockMission,memoryTerminal:memoryMission};
const restore = saved => new Set(Array.isArray(saved)?saved.filter(id=>typeof id==='string' && Object.hasOwn(missions,id)):[]);

export function createSideMissions(saved,{ui,audio,onComplete}){
  let active=true, completed=restore(saved);
  function read(record) {
    if(ui.read)ui.read(record);
    else ui.notify(record.lines.join(' '));
  }
  function interact(target) {
    const {type,room,floor} = target;
    if(!active || !Object.hasOwn(missions,type))return false;
    const record = sideMissionRecords[type];
    if(completed.has(type)){read(record);return true;}
    let inProgress=true;
    const current = () => active && inProgress && !completed.has(type);
    const title = room ? record.title+' · '+room : record.title;
    function ask(lines,options,submit,snapshots) {
      if(!current())return;
      let answered=false;
      ui.choose?.({title,lines,options,snapshots},value=>{
        if(answered || !current())return;
        if(value==null){inProgress=false;return;}
        if(!options.some(entry=>entry.value===value))return;
        answered=true;
        submit(value);
      });
    }
    const play = sound => audio.play(sound,target,floor);
    missions[type](ask,play,()=>{
      if(!current())return;
      inProgress=false;
      completed.add(type);
      play('relay');
      onComplete?.(target);
      read(record);
    });
    return true;
  }
  return {
    interact,
    serialize:()=>[...completed],
    sync(state){completed=restore(state);},
    get completed(){return [...completed].map(type=>sideMissionRecords[type]);},
    dispose(){active=false;},
  };
}
