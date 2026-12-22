import {points} from './house-plan.js';

export function intrusion({s,f,chapter,go,add,tell,cue,sms,dialog,task,hunt,noise,win}){
  const breakIn=chapter('Виктор Петрович'),flight=chapter('Не оглядывайся');
  const p=s.player,n=s.neighbor;
  const victor='Виктор Петрович';
  const hurry='Бегите на третий этаж. Спрячьтесь в кладовке или у соседки.';
  function takeTape(){
    f.tape=true;cue('tape');add('Кассета с записью');tell('Я сунул кассету в карман. Теперь Антон поверит.');
  }
  function warn(){
    if(f.warned){tell('Антон уже едет.');return;}
    f.warned=true;f.anton=true;sms('Сергей','Антон, вызывай милицию. Сосед ломится ко мне. Второй подъезд!');
    sms('Антон','Понял. Минуту, я почти у подъезда.');tell('Главное — успеть к машине.');
  }
  function distract(){
    s.tv=!s.tv;cue('switch',points.tv);
    if(s.tv){noise(points.tv,22);cue('radio',points.tv);}
    tell(s.tv?'На весь дом слышно. Надо отойти от телевизора.':'Я выключил телевизор.');
  }
  const tape=['Забрать кассету',takeTape];
  const mobile={anton:warn,reply:warn};
  breakIn('visitor','Проверить глазок. Можно забрать кассету как улику.',()=>({
    tape:!f.tape&&tape,
    peephole:['Посмотреть в глазок',()=>{
      s.peeking=true;s.torch=false;n.action='talk';go('smile');
    }]
  }));
  breakIn('smile','Выслушать соседа',{},()=>{
    if(s.peeking && s.elapsed<2.8)return;
    const reveal=line=>{
      f.threat=true;
      n.action='watch';
      dialog(victor,line+'\n\n— Ты кассету-то зачем перемотал?',[
        ['Отойти от двери',()=>{s.peeking=false;cue('notice');go('hide');}]
      ]);
    };
    dialog(victor,'— Серёж, всё нормально? Я там свет починил. Давай заодно посмотрю, что у тебя с проводкой.',[
      ['Нет, спасибо. Я уже спать ложусь.',()=>reveal('— Хорошо. Я вот только спросить хотел.')],
      ['Откуда у вас ключ от моей квартиры?',()=>reveal('— А ты откуда про ключ знаешь?')],
      ['Промолчать',()=>reveal('— Я же вижу, ты там стоишь.')]
    ]);
  },()=>tell('Он улыбался. В руке у него была моя отвёртка.'));
  breakIn('hide',()=>s.hidden?'Не выходить. Дождаться, пока он войдёт.':
    'Спрячьтесь в шкафу или под кроватью. Можно позвать Антона · Tab',()=>({
    flat:!f.chain&&['Накинуть цепочку',()=>{
      cue('dial');f.chain=true;f.entry+=7;tell('Цепочка задержит его на несколько секунд.');
    }],
    chair:!f.chair&&['Подпереть дверь стулом',()=>{
      cue('creak',points.flat);f.chair=true;f.entry+=9;tell('Спинка застряла под ручкой.');
    }],
    tape:!f.tape&&tape,tv:[s.tv?'Выключить телевизор':'Отвлечь его телевизором',distract]
  }),dt=>{
    const crossed=t=>s.elapsed>=t&&s.elapsed-dt<t;
    if(crossed(2.4)){cue('creak',points.flat);tell('С той стороны в скважину медленно вошёл ключ.',3.1);}
    if(crossed(6)){cue('knock',points.flat);n.action='knock';tell('— Серёж, ну хватит уже. Давай нормально поговорим.',4);}
    if(crossed(12)){cue('slam',points.flat);tell('Второй оборот.');}
    if(s.hidden)f.entry=Math.min(f.entry,s.elapsed+3.1);
    if(s.elapsed>=f.entry){
      cue('break',points.flat);s.doors.flat=true;f.chair=f.chain=false;
      hunt();go('intruder',false);
      if(s.tv){cue('radio',points.tv);noise(points.tv,20);}
    }
  },()=>{
    f.entry=21;cue('knock',points.flat);
    tell('Мне надо было выиграть время. Цепочка, стул у магнитофона… Или сразу в шкаф.',6);
  },mobile);

  const scramble=()=>({
    tv:[s.tv?'Выключить телевизор':'Отвлечь телевизором',distract],
    tape:!f.tape&&['Включить магнитофон',()=>{
      cue('tape',points.tape);cue('knock',points.tape);noise(points.tape,21);
    }]
  });
  function crossedThreshold(){
    if(p.z>7.23){
      f.atHome=false;s.torch=false;s.freeDoors=['store','dwelling','bath'];
      go('search',false);cue('notice');tell('Сверху раздался топот. Бежать до самого низа я не успевал.',4);
      return true;
    }
  }
  breakIn('intruder',()=>s.hidden?'Не двигаться. Слушать шаги.':'Скройтесь от соседа и найдите выход',scramble,()=>{
    if(crossedThreshold())return;
    if(s.hideSafe && s.hidden)go('escape',false);
  },()=>tell('Он вошёл. Главное — не выдать себя.'));
  breakIn('escape',()=>s.hidden?'Он отошёл. Выйдите из укрытия · R':'Бегите на лестницу · Shift',scramble,crossedThreshold);
  flight('search',()=>s.hidden?'Дайте ему пройти мимо. Не выдавайте себя.':hurry,{},()=>{
    if(s.hidden && s.hideSafe && p.y===6){
      s.doors.exit=false;
      go('latch');
    }else if(!s.hidden && p.y<5.55 && !f.overshot){
      f.overshot=true;tell('Внизу заклинило задвижку. Сначала надо оторваться от него на третьем этаже.',6);
    }
  });
  flight('latch',()=>s.hidden?'Можно выходить · R. Спускайтесь к выходу.':'Открыть задвижку справа от двери первого этажа',{
    latch:['Освободить заклинившую задвижку',()=>{
      cue('creak',points.latch);
      task('Тяну на себя…',2.4,()=>{
        cue('slam',points.exit);s.doors.exit=true;go('yard',false);
        tell(f.anton?'Фары! Антон ждал справа от подъезда.':'На первом этаже справа горел свет. Надо разбудить жильцов!',4);
      });
    }]
  });
  function finish(){
    cue('slam');
    const rescue=f.anton?'Антон рванул с места, едва я захлопнул дверь. В зеркале я увидел, как Виктор Петрович спокойно развернулся и пошёл домой.':
      'Женщина открыла окно и подняла такой крик, что свет зажёгся во всём доме. Из нашего подъезда так никто и не вышел.';
    if(f.invoice&&f.cut&&f.voicemail&&f.ledger){
      win('Последнее сообщение',[
        rescue,
        'В милиции разложили всё на столе. Два дубликата. Два среза на проводе. В журнале два почерка. Мой голос в чужой трубке. Виктор Петрович уверял, что жил один.',
        'В январе я сменил квартиру и номер. Через неделю пришло сообщение с моей старой симки.',
        '«А теперь ты дверь закрыл?»'
      ]);
    }else if(f.anton&&f.tape){
      win('Я успел',[
        rescue,
        'Утром Виктора Петровича задержали. Про кассету я вспомнил, только когда стал снимать куртку в отделении.',
        'На экспертизе убрали шум. После слов «Выходи давай» на плёнке отчётливо слышно, как кто-то отвечает из шкафа. Имя этого человека я до сих пор не знаю.'
      ]);
    }else{
      win('Никого не нашли',[
        rescue,
        'Участковый повёл меня на четвёртый этаж. В квартире под моей не оказалось ни жильцов, ни мебели. Только патрон с новой лампочкой на длинном проводе.',
        'На выезде из Сосновки Вовка спросил, кто это на кассете так тяжело дышит. Я велел ему стереть запись.'
      ]);
    }
  }
  flight('yard',()=>f.anton?'Бегите к машине Антона справа от подъезда':'Стучите в освещённое окно справа от подъезда',
    ()=>f.anton?{car:['Запрыгнуть в машину',finish]}:{help:['Кричать и стучать в окно',finish]});
}
