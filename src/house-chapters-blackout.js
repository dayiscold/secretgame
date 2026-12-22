import {points} from './house-plan.js';

export function blackout({s,f,chapter,go,add,remove,tell,cue,sms,dialog,task,walk,place}){
  const trash=chapter('Мусор'),returning=chapter('Кто-то был здесь'),p=s.player;
  const victor='Виктор Петрович';
  trash('garbage','Завязать пакет под кухонной раковиной',{
    garbage:['Собрать мусор',()=>{
      cue('creak');task('Завязываю пакет…',2.4,()=>{
        f.bin=true;add('Мусор');go('takeKeys');tell('До баков две минуты. В куртке или так добежать?');
      });
    }]
  },null,()=>walk([0,9,7.7]));
  trash('takeKeys','Взять ключи с тумбочки у телефона',{
    keys:['Взять ключи',()=>{
      f.keys=false;add('Ключи');cue('dial');go('leave');
    }]
  });
  trash('leave','Выйти на лестницу',{
    flat:['Открыть дверь',()=>{
      s.doors.flat=true;s.tv=false;cue('door');go('lock');
    }]
  });
  trash('lock','Выйти на площадку и запереть квартиру',()=>p.z>7.35?{
    flat:['Закрыть дверь на два оборота',()=>{
      s.doors.flat=false;f.atHome=false;cue('creak');
      tell('Два оборота. Я потянул за ручку и убедился, что закрыл.');go('down');
    }]
  }:{});
  trash('down','Спуститься по лестнице с пакетом',{},()=>{
    if(p.y<11.63){
      s.power=false;cue('blackout');s.torch=false;
      go('dark');
    }
  });
  trash('dark','Спуститься к Виктору Петровичу на четвёртый этаж',{
    neighbour:['Окликнуть соседа',()=>{
      f.escort=true;place([.45,9,7.78],'talk');
      dialog(victor,'— Серёж? Это ты там? Не пугайся, это я. Опять пробки. Давай посвечу.',[
        ['Я чуть не навернулся. Спасибо.',()=>escort(false)],
        ['Вы же только что меняли лампочку?',()=>escort(true)]
      ]);
      function escort(asked){
        tell(asked?'— Да тут весь стояк менять пора. Постой, я первый пойду.':'— Держись за перила, тут одной ступеньки не хватает.',6);
        walk([1.13,3,7.75]);go('escort');
      }
    }]
  },dt=>{
    const crossed=t=>s.elapsed>=t&&s.elapsed-dt<t;
    if(crossed(1.6))cue('breath',[.3,9.7,8]);
    if(crossed(3.2)){cue('switch',points.neighbour);f.escort=true;tell('— Серёж? Сюда. На свет.');}
  },()=>place([.45,9,7.78]));
  trash('escort','Спуститься к электрощиту на втором этаже',{
    panel:['Придержать дверцу щитка',()=>{
      cue('creak');dialog(victor,'— Глянь, вон тот крайний. Чёрный весь. Ты ступай к бакам. Я пока тут сам справлюсь.',[
        ['А у меня в квартире свет есть?',()=>{tell('— В квартирах отдельная линия, не переживай.');go('bottom');}],
        ['Может, позвонить в аварийную?',()=>{tell('— Уже звонил. Им сегодня не до нас.');go('bottom');}]
      ]);
    }]
  },()=>{
    if(p.y<6.65&&!f.onThird){
      f.onThird=true;cue('slam',points.dwelling);
      tell('Хлопнула дверь на третьем. У соседки не горел свет, хотя музыка всё ещё играла.',5);
    }
  });
  trash('bottom','Выйти во двор через дверь первого этажа',{
    exit:['Нажать кнопку выхода',()=>{
      cue('switch');s.doors.exit=true;go('dump');
      tell('Баки стояли слева от подъезда, за сугробом.');
    }]
  });
  trash('dump','Выбросить пакет в бак слева при выходе',{
    bin:['Поднять крышку бака',()=>{
      cue('slam',points.bin);remove('Мусор');f.outside=true;f.bin=false;go('figure');
    }]
  },()=>{
    if(p.z<-.4){
      s.doors.exit=false;f.escort=false;place(null);
    }
  });
  trash('figure','Обернуться от бака и посмотреть на кухню пятого этажа',{},()=>{
    const dx=-2-p.x,dz=-p.z;
    const facing=-(dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))/Math.hypot(dx,dz);
    if(facing>.87 && p.pitch>.38&&p.z<0&&!f.seen){
      f.seen=true;f.atWindow=s.elapsed;cue('glass',[-2,13,.1]);
      tell('У меня на кухне кто-то подошёл к окну. Я видел, как он приподнял занавеску.',6);
    }
    if(f.seen && s.elapsed-f.atWindow>4){
      f.figure=false;f.unknown=true;sms('Неизвестный','Ты дверь-то закрыл?');go('sms');
    }else if(!f.seen&&s.elapsed>30){
      tell('Левое окно прямо над подъездом. Нужно отойти от стены и поднять голову.');
    }
  },()=>{f.figure=true;tell('На пятом этаже дрогнул свет. С моей стороны.');});
  trash('sms','Прочитать СМС на телефоне · Tab',{},()=>{
    if(!s.unread)go('back');
  },null,{unknown:()=>{cue('breath');tell('Молчание. Только слышно, как кто-то дышит.');go('back');}});
  trash('back','Вернуться в подъезд',{
    exit:['Открыть подъезд ключом',()=>{
      cue('dial');s.doors.exit=true;go('flashlight');
      tell('Кто мог войти? Запасной ключ остался у хозяйки, а она живёт за триста километров.',6);
    }]
  });
  trash('flashlight','Проверить электрощит на втором этаже',{
    panel:['Поднять брошенный фонарь',()=>{
      f.panel=true;add('Фонарь');s.torch=true;cue('switch');go('return');
      tell('Ни инструментов, ни Виктора Петровича. Только фонарь. У петли торчал обрывок провода.',6);
    }]
  },()=>{if(p.z>3)s.doors.exit=false;});
  trash('return','Подняться к квартире на пятый этаж · F фонарь',{
    flat:['Проверить замок',()=>{
      dialog('Дверь','Я повернул ключ всего один раз. Замок открылся.',[
        ['Толкнуть дверь',()=>{s.doors.flat=true;cue('creak');f.changed=true;s.tv=true;f.channel=2;go('secure');}]
      ]);
    }]
  },()=>{
    if(p.y>7&&!f.calling){
      f.calling=true;cue('boots',[0,6,8]);
      tell('Я остановился на ступеньке. Снизу сделали ещё два шага.');
    }
    if(p.y>9.6&&!f.whisper){
      f.whisper=true;cue('breath',[0,9,7.8]);tell('От двери Виктора Петровича пахло моей зубной пастой.');}
  });

  returning('secure','Войти и запереть дверь изнутри',()=>p.z<6.67?{
    flat:['Запереть оба замка',()=>{
      s.doors.flat=false;f.atHome=true;cue('creak');
      go('trail');tell('На коврике блестела вода. Я ещё стоял в ботинках, а следы вели к шкафу.',6);
    }]
  }:{});
  returning('trail','Осмотреть шкаф в прихожей',{
    closet:['Раздвинуть вешалки',()=>{
      cue('creak');task('Проверяю за пальто…',2,()=>{
        tell('В шкафу пусто. Внизу остался окурок. Я не курил уже два года.',6);go('bath');
      });
    }]
  });
  returning('bath','Проверить ванную справа от входа',{
    bath:['Проверить за занавеской',()=>{
      s.doors.bath=true;cue('dishes');go('cups');
      tell('В раковине тонкой струйкой текла вода. Я закрутил кран и прислушался. С кухни звякнул фарфор.',6);
    }]
  });
  returning('cups','Осмотреть кухонный стол',{
    meal:['Потрогать вторую кружку',()=>{
      dialog('Чай','Обе кружки тёплые. В одной плавала лимонная корка. В другой на дне лежала моя отвёртка.',[
        ['Посмотреть на кухонный замок',()=>{go('frame');}],
        ['Проверить телевизор',()=>go('wrongChannel')]
      ]);
    }]
  });
  returning('frame','Проверить форточку на кухне',{
    window:['Осмотреть шпингалет',()=>{
      cue('creak');tell('Изнутри закрыта. А я оставил её открытой.');go('wrongChannel');
    }]
  });
  returning('wrongChannel','Проверить телевизор в комнате',{
    tv:['Выключить телевизор',()=>{
      s.tv=false;cue('switch');go('call');
      tell('Кто включил спорт? В тишине отчётливо слышно, как вращаются катушки магнитофона.',6);
    }]
  });
  returning('call','Позвонить Антону · Tab',{},null,null,{anton:()=>{
    cue('phone');dialog('Антон','— Да, Серый. Только с трассы свернул. Что у тебя там за голоса?',[
      ['Приезжай скорее. Кажется, ко мне залезли.',()=>{f.anton=true;sms('Антон','Я у вашего поворота. Как подъеду, моргну фарами.');go('rewind');}],
      ['Это телевизор. Перезвоню.',()=>{tell('Я не хотел втягивать Антона. Зря.');go('rewind');}]
    ]);
  }});
  returning('rewind','Остановить магнитофон и отмотать запись',{
    tape:['Нажать «Стоп» и перемотать',()=>{
      cue('tape');task('Перематываю кассету…',3,()=>go('listenTape'));
    }]
  });
  returning('listenTape','Найти на плёнке момент, когда я вышел',{
    tape:['Нажать «Пуск»',()=>{
      cue('tape');dialog('Сторона Б','«'+f.greeting+'» Мой голос. Стук. Потом телевизор. До конца кассеты совсем немного.',[
        ['Прокрутить до хлопка входной двери',()=>{cue('slam',points.tape);go('voices');}],
        ['Проверить отрывок перед этим',()=>{cue('knock',points.tape);tell('Слышно, как сосед отдаёт мне горошек. Нужен момент чуть позже.',5);}]
      ]);
    }]
  });
  returning('voices','Прислушаться к записи',{},dt=>{
    const passed=t=>s.elapsed>=t&&s.elapsed-dt<t;
    if(passed(.5)){cue('creak',points.tape);tell('Замок. Кто-то вставил ключ сразу, как я спустился.',4);}
    if(passed(5)){cue('boots',points.tape);tell('На записи раздался голос Виктора Петровича.',3.8);}
    if(passed(9)){cue('radio',points.tape);tell('— Он уже внизу. Выходи давай.',4);}
    if(passed(13)){cue('breath',points.tape);tell('Второй вдох. Совсем рядом с микрофоном.',4);}
    if(passed(17)){cue('ring',points.flat);place([0,12,7.86]);s.power=true;go('visitor');}
  });
}
