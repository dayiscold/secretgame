// All panels use KeyboardEvent.code. Keep the current panel when stepping
// away from a station so that a half-finished repair can be resumed.
const vectors={
  ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],
  KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]
};

function sequence(title,instruction,lines,answer,action){
  let input='';
  return {
    title,instruction,hint:'0–9  Ввод   Пробел  Стереть   Enter  '+action,
    lines:()=>[...lines,'','  >  '+input.padEnd(answer.length,'_').split('').join('  ')],
    edit(key){
      if(key==='Space')input=input.slice(0,-1);
      if(/^Digit\d$/.test(key) && input.length<answer.length)input+=key[5];
    },
    check(){
      if(input.length<answer.length)return 'Заполните все позиции.';
      if(input!==answer){
        input='';
        return 'Ошибка. Попробуйте другую комбинацию.';
      }
    }
  };
}

function phone(i){
  return sequence('Ручной коммутатор',
    'Проложите линию от входа к дежурному. Наберите номера гнёзд по порядку.',
    i?[
      '  7   Паровая → Дежурный',
      '  1   Вход    → Шахта',
      '  2   Склад   → Шахта',
      '  4   Узел    → Паровая',
      '  9   Шахта   → Узел',
      '  5   Узел    → Склад'
    ]:[
      '  6   Башня  → Пульт',
      '  4   Завод  → Обрыв',
      '  8   Вход   → Центр',
      '  2   Пульт  → Дежурный',
      '  3   Центр  → Башня',
      '  5   Центр  → Завод'
    ],i?'1947':'8362','Соединить');
}

function lock(i){
  // Both locks have the same deduction pattern with a different dial.
  const dial=s=>i?s.replace(/\d/g,n=>(Number(n)+3)%10):s;
  return sequence(i?'Ворота · кодовый замок':'Шкаф путевых листов',
    'Код из трёх разных цифр. В каждой строке указаны все совпадения. «Мимо» означает верную цифру на чужом месте.',
    ['682   Одна на месте','614   Одна мимо','206   Две мимо','738   Совпадений нет','780   Одна мимо'].map(dial),
    dial('042'),'Открыть');
}

function tape(){
  return sequence('Магнитофон · смена № 2',
    'Ленту разрезали. Соберите фрагменты по времени, начиная с вечерней смены. После полуночи дата сменилась.',
    ['1   23:52   «Где третий?»','2   00:11   «Рацию бы сменить»',
      '3   23:41   «Принимаю смену»','4   00:04   «Третий на связи»','5   00:20   [обрыв записи]'],
    '31425','Пуск');
}

function power(i){
  const loads=[[3,11,5,13,7],[9,4,7,13,11],[11,8,5,20,14]][i];
  const required=[24,27,27][i];
  const on=new Set();
  const current=()=>loads.reduce((total,value,j)=>total+(on.has(j)?value:0),0);
  return {
    title:['Связь','Красные огни','Насосная'][i]+' · резерв',
    instruction:'Подберите автоматы так, чтобы сумма токов точно совпала с номиналом реле.',
    hint:'1–5  Переключить автомат   Enter  Подать ток',
    lines:()=>[
      ...loads.map((value,j)=>'  '+(j+1)+'   '+(on.has(j)?'[×]':'[ ]')+'   '+String(value).padStart(2)+' А'),
      '', '  Ток   '+current()+' А  /  '+required+' А'
    ],
    edit(key){
      if(!/^Digit[1-5]$/.test(key))return;
      const j=Number(key[5])-1;
      if(on.has(j))on.delete(j);else on.add(j);
    },
    check(){
      if(current()<required)return 'Мало тока. Реле не сработало.';
      if(current()>required)return 'Перегрузка. Отключите часть автоматов.';
    }
  };
}

function radio(i){
  let frequency=15200;
  const target=i?15070:15540;
  const readout=f=>(f/100).toFixed(2).replace('.',',')+' МГц';
  return {
    title:i?'Ретранслятор':'Волна автопарка',
    instruction:'Вычислите рабочую частоту с учётом поправки. Добейтесь чистого звука.',
    hint:'↑ ↓  Шаг 1 МГц   ← →  Шаг 0,1 МГц   Enter  Приём',
    lines(){
      const error=Math.abs(target-frequency);
      const level=Math.max(0,20-Math.ceil(error/20));
      return [
        ' Канал     '+readout(i?15250:15400),
        ' Поправка  '+(i?'−1,80':'+1,40')+' МГц',
        '', ' Приёмник  '+readout(frequency),
        ' ['+'|'.repeat(level).padEnd(20)+']','',
        error===0?' «Слышно меня? Приём!»':error<=30?' [обрывки речи]':' [белый шум]'
      ];
    },
    edit(key){
      const [x,y]=vectors[key]??[0,0];
      frequency=Math.max(14500,Math.min(16000,frequency+x*10-y*100));
    },
    check(){
      if(frequency!==target)return frequency<target?'Поднимите частоту.':'Понизьте частоту.';
    }
  };
}

function map(i){
  const rows=i?[
    '#...#....#..','#.#.#.##.#.#','X.#...#..#.#','###.###.##.#',
    '...#..#....#','##.##.####.#','...........#'
  ]:[
    '...#...#...X','##.#.#.#.###','...#.#.#...#','.###.#.###.#',
    '.....#.....#','.#####.#####','.....#.....#'
  ];
  let x=0,y=i?6:0;
  return {
    title:i?'План убежища':'План школьного двора',
    instruction:'Проведите метку @ к выходу X. Решётками отмечены перекрытые проходы.',
    hint:'Стрелки или WASD  Путь   Enter  Подтвердить',
    lines:()=>rows.map((row,j)=>row.split('').map((cell,k)=>{
      if(j===y && k===x)return cell==='X'?'✓':'@';
      return cell==='#'?'▓':cell==='.'?'·':cell;
    }).join(' ')),
    edit(key){
      const [dx,dy]=vectors[key]??[0,0];
      const cell=rows[y+dy]?.[x+dx];
      if(cell && cell!=='#'){x+=dx;y+=dy;}
    },
    check(){
      if(rows[y][x]!=='X')return 'Сначала доведите метку до выхода.';
    }
  };
}

const panels={phone,power,radio,map,tape,lock};
export function createDevice(kind,variant=0){
  const panel=panels[kind](variant);
  let done=false,status='',remaining=0;
  return {
    get done(){return done;},
    press(code){
      if(done)return;
      if(code==='Enter'||code==='NumpadEnter'){
        const error=panel.check();
        done=!error;
        status=error??'Готово';
        remaining=4;
      }else{
        panel.edit(code.replace(/^Numpad/,'Digit'));
        status='';
      }
    },
    update(dt){
      if(!done && remaining>0 && (remaining-=dt)<=0)status='';
    },
    view(){
      const {title,instruction,hint}=panel;
      return {title,instruction,lines:panel.lines(),hint,status};
    }
  };
}
