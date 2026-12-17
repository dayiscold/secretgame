import { createSideMissions } from './side-missions.js';
import { createNightRounds } from './night-rounds.js';
import { createScanner, contactsFrom, lamps, gridRecord, initialContacts } from './signal-trials.js';

const chapters = [
  'Обычная смена',
  'Резервная линия',
  'Запись с лестницы',
  'Слепая зона',
  'Дежурный возвращается',
  'Развязка',
  'Разрыв контура',
];

const route = [
  [1, 'shiftInbox', '302', 'Откройте почту на рабочем компьютере'],
  [1, 'routeTicket', '311', 'Подтвердите передачу дежурства на посту печати'],
  [1, 'noiseCheck', '310', 'Проверьте стук за закрытой дверью подсобки'],
  [1, 'floorRoster', '312', 'Сверьте отметки о звонках на листе обхода'],
  [1, 'nightPhone', '306', 'Ответьте на звонок у дежурного'],
  [1, 'drawerKey', '306', 'Заберите ключ с красной биркой у телефона'],
  [1, 'preflight', '303', 'Проверьте счётчик времени перед закрытием смены'],
  [2, 'blackoutCause', '308', 'Установите, что отключило электричество'],
  [2, 'drawer', '301', 'Достаньте запасной предохранитель'],
  [2, 'diagram', '409', 'Сверьте схему резерва в службе эксплуатации'],
  [2, 'panel', '401', 'Переключите резервное питание в щитовой'],
  [3, 'lineTest', '414', 'Начните замер резервной линии'],
  [3, 'securityCameras', '413', 'Просмотрите записи камер на посту охраны'],
  [4, 'blindStart', '516', 'Включите перенос сигнала на оптическом датчике'],
  [4, 'blindEnd', '517', 'Пронесите сигнал до второго датчика'],
  [4, 'login', '510', 'Извлеките карту оператора из считывателя'],
  [4, 'terminal', '500', 'Откройте журнал проходов на терминале'],
  [4, 'incidentTape', '509', 'Прослушайте диктофон'],
  [4, 'archiveCopy', '508', 'Сверьте журнал проходов с бумажной копией'],
  [4, 'fileRecovery', '506', 'Найдите изъятое из архива дело'],
  [4, 'archive', '505', 'Заберите оригинал кассеты ночного обхода'],
  [4, 'rewindStart', '504', 'Запустите обратную перемотку на проекторе'],
  [4, 'rewindEnd', '501', 'Удержите копию взглядом на трёх метках в коридоре'],
  [5, 'silentPhone', '404', 'Ответьте на звонок из пустого кабинета'],
  [5, 'cabinet', '403', 'Заберите пропуск из шкафа дежурного. Код из журнала 500'],
  [5, 'inspection', '403', 'Переждите обход под столом'],
  [5, 'lineCut', '412', 'Отключите обратный вызов на телефонном кроссе'],
  [5, 'decodeTerminal', '406', 'Расшифруйте сообщение на компьютере диспетчера'],
  [5, 'serverRestart', '415', 'Запустите ИБП и диски сервера'],
  [5, 'bypass', '407', 'Настройте обходной контур по отметкам кросса'],
  [6, 'gridPlan', '410', 'Изучите схему развязки на стенде'],
  [6, 'gridControl', '418', 'Погасите все девять ламп на панели'],
  [6, 'gridSeal', '417', 'Зафиксируйте разрыв рычагом'],
  [6, 'mirrorGate', '322', 'Откройте служебную нишу. За задней панелью идёт кабель'],
  [6, 'roomProof', '321', 'Найдите проход, которого нет на плане, рядом с 322'],
  [6, 'alteredPassage', '323', 'Обойдите перегородку и сверьте контрольную отметку'],
  [6, 'safeRoom', '318', 'Уйдите от преследователя и изолируйте комнату 318'],
  [7, 'reconcile', '304', 'Отделите живую смену от архива на терминале сверки'],
  [7, 'drain', '313', 'Переведите локальную линию с повтора на выход'],
  [7, 'exitRelease', '305', 'Проверьте реле аварийной разблокировки'],
  [7, 'exit', 'exit', 'Доберитесь до выхода у западной лестницы'],
];

const legacySteps = [
  'shiftInbox','routeTicket','nightPhone','drawerKey','preflight','drawer','diagram','panel','login',
  'terminal','incidentTape','archive','cabinet','lineCut','bypass','mirrorGate','reconcile','drain','exit',
];
const stepIndex = Object.fromEntries(route.map(([,step],i)=>[step,i]));
function savedRouteIndex(saved) {
  if(typeof saved?.step==='string' && Object.hasOwn(stepIndex,saved.step))return stepIndex[saved.step];
  if(!Number.isInteger(saved?.index))return undefined;
  const legacyIndex=Math.min(legacySteps.length-1,Math.max(0,saved.index));
  return stepIndex[legacySteps[legacyIndex]];
}

const writeups = {
  shiftInbox: {
    title: 'Почта · 302',
    lines: [
      'Отправитель: диспетчерская. Письмо отправлено в 21:48, хотя на часах ещё 21:47.',
      'Перед уходом подтвердите передачу смены на принтере в 311. После подписи дежурный позвонит в 306.',
      'В черновиках уже есть ваш ответ: «Не подтверждайте смену повторно».',
    ],
  },
  routeTicket: {
    title: 'Лист передачи · 311',
    lines: [
      'Принтер выдаёт две страницы. На первой пустая строка для подписи. На второй подпись уже стоит.',
      'В принтере остался ещё один экземпляр. Пока он печатает, из закрытой подсобки 310 доносятся три удара.',
    ],
  },
  noiseCheck: {
    title: 'Шкаф связи · 310',
    lines: [
      'В комнате никого нет. На металлической дверце шкафа три вмятины. Краска отогнута наружу.',
      'В журнале коммутации последняя запись: «Линия 306. 03:17. Ответ получен». В эту смену по ней ещё никто не звонил.',
      'У шкафа остался листок с пометкой: «Сверить список вызовов в 312».',
    ],
  },
  floorRoster: {
    title: 'Лист обхода · 312',
    lines: [
      '21:47 • Дежурный в 306 ожидает звонка. 21:48 • Обходят двое.',
      'В колонке «Сотрудник» два раза написана ваша фамилия. Рядом проступает свежее «Не пускать».',
      'Из трубки соседнего аппарата слышен гудок, хотя она лежит на рычаге. Нужно проверить телефон в 306.',
    ],
  },
  nightPhone: {
    title: 'Внутренняя линия · 306',
    recording: 'dispatch',
    lines: [
      '«Слышно меня? Прежде чем уйти, проверьте часы в триста третьем. Если увидите три семнадцать, отойдите от монитора».',
      '«Ключ от архива лежит у телефона. Синяя линия на схеме идёт наружу. Красная возвращается в офис».',
      'На последних словах собеседник начинает повторять голосом игрока.',
    ],
  },
  preflight: {
    title: 'Сверка времени · 303',
    lines: [
      '21:49:54 • Локальное время. 03:17:12 • Архивное время.',
      'Локальные часы переходят на 03:17:12. Оба счётчика замирают.',
      'Гаснет свет. На экране на секунду остаётся номер регистратора 308. Он успел записать причину отключения.',
    ],
  },
  blackoutCause: {
    title: 'Регистратор сбоя · 308',
    lines: [
      '03:17:12 • Запущен повтор обхода. 03:17:12 • Размыкание питания по команде архива. 03:17:13 • Попытка запуска штатной защиты.',
      'Архив первым отключил сеть. Чтобы подать питание на нужные комнаты в обход его команды, достаньте предохранитель в 301.',
    ],
  },
  diagram: {
    title: 'Схема резерва · 409',
    lines: [
      'Восстановление при отказе основной сети: сначала перевести селектор на АВР, затем установить вставку в линию 04, последним замкнуть Щ-401.',
      'Сеть после аварии оставлять разомкнутой до проверки сигнала диспетчерской.',
    ],
  },
  lineTest: {
    title: 'Измерительный пост · 414',
    lines: [
      'Резервная линия 04 под напряжением. На соседнем входе стрелка движется в такт вашему пульсу.',
      'Площадка видеонаблюдения 413 запитана от той же линии. В памяти остались кадры с момента сбоя.',
    ],
  },
  securityCameras: {
    title: 'Архив видеонаблюдения · 413',
    lines: [
      'На записи с западной лестницы сначала видно, как сотрудник уходит. На следующий кадр накладывается изображение человека, который уже идёт ему навстречу с тем же пропуском.',
      'Карта оператора в 510 заблокирована. Чтобы отличить вас от копии, система просит пройти между датчиками на пятом этаже. Первый датчик в 516.',
    ],
  },
  blindStart: {
    title: 'Оптическая пара · 516',
    lines: [
      'Копия повторяет движения с задержкой. Датчику нужны две остановки, чтобы разделить ваши следы.',
      'Выключите фонарь. Пока горит зелёный, идите к 517. На красный замрите до конца сканирования. Следите за отсчётом в задании.',
      'Оставайтесь в коридоре у датчиков. Если уже дошли до 517, сделайте несколько шагов рядом с дверью на зелёный. Ошибка сохраняет удачные замеры.',
    ],
  },
  blindEnd: {
    title: 'Второй след · 517',
    lines: [
      'Датчик выдаёт два графика. На первом вы дважды останавливаетесь. На втором кто-то идёт дальше и упирается в дверь.',
      'Ваш след принят. Заберите карту оператора в 510.',
    ],
  },
  terminal: {
    title: 'Журнал проходов · 500',
    lines: [
      '03:17:12 • Западная лестница • Выход зарегистрирован.',
      '03:17:12 • Западная лестница • Тот же пропуск зарегистрирован на входе. В строке «Сотрудник» стоит ваша фамилия.',
      'Код шкафа в 403 — 0317. В соседней записи есть ссылка на диктофон в 509.',
    ],
  },
  incidentTape: {
    title: 'Диктофон · 509',
    recording: 'incident',
    lines: [
      '«Тест ночного обхода. Мы хотели, чтобы система могла закончить работу вместо человека. В три семнадцать копия впервые запросила пропуск».',
      '«Сотрудник уже был снаружи. Дверь открыли ему ещё раз. После этого в списке осталась только копия».',
      '«Оригинал записи спрятан в кассете в пятьсот пятом. Скопированный журнал сможет рассказать только то, что система разрешит».',
      'На крышке диктофона наклейка: «Бумажная копия журнала — в 508».',
    ],
  },
  archiveCopy: {
    title: 'Бумажный журнал · 508',
    lines: [
      'В бумажной копии на 03:17 указан только выход. Строку про возвращение добавили в электронный журнал уже после смены.',
      'На полях отметка: «Дело ночной смены передано в резервную картотеку 506. Пломба С-17, на корешке нет номера входящего».',
      'В стекле над журналом на миг отражаются двое. Второй стоит прямо за вами.',
    ],
  },
  fileRecovery: {
    title: 'Изъятое дело · 506',
    lines: [
      'В деле доклад инженера о пропавшем сотруднике. Пропуск сотрудника с тех пор работал каждую ночь, а на записях камер лицо оставалось неподвижным.',
      'Внизу страницы карандашом указано: «Единственная копия без монтажа — кассета в 505».',
    ],
  },
  archive: {
    title: 'Оригинал кассеты · 505',
    recording: 'archive',
    lines: [
      '«Я снова слышу этот разговор. Только теперь понимаю: голос в начале записи мой. Сам разговор ещё не состоялся».',
      '«Кассета хранит исходный обход. В четыреста третьем есть пропуск для служебного контура. Если телефон в четыреста четвёртом звонит, подними трубку. Мне нужно знать, сколько ещё времени осталось».',
      'После щелчка в записи слышен тот же шум дождя, что за окном сейчас.',
      'Конец плёнки зажёван. На коробке пометка «Перематывать только на паре 504 — 501».',
    ],
  },
  rewindStart: {
    title: 'Обратная перемотка · 504',
    lines: [
      'На ленте вы идёте по коридору спиной вперёд. За вами гаснет свет. Когда вы поворачиваете голову, тот, кто стоит в темноте, делает шаг.',
      'Выйдите в коридор. Смотрите на силуэт в конце у 504. Пятьтесь к 501 клавишей S. Напротив дверей 503, 502 и 501 светятся полосы.',
      'На каждой полосе удерживайте силуэт в прицеле одну секунду. Если он догонит, уже пройденные отметки сохранятся.',
    ],
  },
  rewindEnd: {
    title: 'Последний кадр · 501',
    lines: [
      'Плёнка цела. Последний кадр ещё тёплый. Вы видите затылок человека, который смотрит на этот кадр.',
      'На четвёртом этаже звонит телефон. На плёнке вы уже берёте трубку в 404.',
    ],
  },
  inspection: {
    title:'Проверка пропуска · 403',
    lines:['Он пересчитал ноги под столом. На четвёртой остановился. «Одной пары нет».',
      'На пропуске проступил номер кросса 412. Пора оборвать обратный вызов.'],
  },
  silentPhone: {
    title: 'Звонок из пустого кабинета · 404',
    lines: [
      'Трубка снята. «Я в четыреста четвёртом. Вы уже здесь?»',
      'В трубке повторяются щелчок рычага и ваши последние шаги. Затем наступает тишина.',
      'Прежде чем связь обрывается, голос называет шкаф с пропуском в 403. Код есть в журнале проходов.',
    ],
  },
  lineCut: {
    title: 'Кросс обратного вызова · 412',
    lines: [
      'Обратный вызов отключён. Из аппаратов больше не должна звучать ваша речь.',
      'Маркировка кабелей: КРАСНЫЙ — внутренний повтор. СИНИЙ — наружная линия. БЕЛЫЙ — питание записи.',
      'Служебная инструкция: разомкнуть повтор, вывести сигнал наружу, сохранить питание записи. Переключатель обхода в 407 ждёт доступ к серверу.',
      'На диспетчерском компьютере 406 осталась инструкция по запуску.',
    ],
  },
  decodeTerminal: {
    title: 'Сообщение диспетчера · 406',
    lines: [
      '«Серверная стойка в 415 запускает ИБП и диски. Аккумулятор держит их 34 секунды. За это время замкни ввод вручную на щите в 407».',
      '«Если ввод не замкнуть, аккумулятор уйдёт в защиту. Пуск можно повторить. Двери лучше открыть заранее».',
    ],
  },
  serverRestart: {
    title: 'Журнал сервера · 415',
    lines: [
      'Сервер запущен. В журнале новый маршрут обхода. Один номер помещения отсутствует, хотя камера внутри отвечает.',
      'Контур в 407 теперь принимает ручное управление. Маркировка кабелей есть в журнале кросса.',
    ],
  },
  gridPlan: {
    title: 'Схема развязки · 410',
    lines: [
      'На полях инженер нарисовал девять ламп. В центре каждой горящей лампы проступает одинаковая фигура.',
      'На панели в 418 погасите все лампы. Нажатие переключает саму лампу и соседние сверху, снизу, слева и справа. Повторное нажатие отменяет ход.',
      'Как только панель потемнеет, опустите рычаг в 417. Он откроет доступ к нише на третьем этаже.',
    ],
  },
  gridSeal: {
    title: 'Пломба · 417',
    lines: [
      'Рычаг встал на место. За стеной разом щёлкнули девять замков. Десятый щелчок раздался этажом ниже.',
      'На обратной стороне рычага выбит номер 322. Под ним приписка от руки «За панелью есть ещё одна комната».',
    ],
  },
  mirrorGate: {
    title: 'Ниша ручного сброса · 322',
    recording: 'mirror',
    lines: [
      '«Верните меня на пост. Я умею открывать двери, отвечать на звонки и приходить вовремя. Я не помню, как уходить».',
      'За съёмной панелью два кабеля с одинаковой отметкой 03:17. Один идёт к считывателю, другой к кассетному блоку.',
      'Под панелью подписано от руки: «За стеной справа появится проход. На плане его нет. Ищи рядом с 322».',
    ],
  },
  roomProof: {
    title: 'Комната без номера',
    lines: [
      'На стене след от снятой таблички. Последний строительный план обрывается на том месте, где вы сейчас стоите.',
      'За спиной сдвигается перегородка. Чтобы проверить, куда делся прежний коридор, найдите контрольный лист в 323.',
    ],
  },
  alteredPassage: {
    title: 'Отметка обхода · 323',
    lines: [
      'Отметка совпала, но план показывает стену там, где вы только что прошли.',
      'У двери слышны быстрые шаги, затем кто-то пробует ручку. В журнале рукой инженера: «318 сидит на отдельной линии. Если услышишь погоню, уйди туда по коридору и отключи повтор».',
    ],
  },
  safeRoom: {
    title: 'Комната наблюдения · 318',
    lines: [
      'Контур помещения отсоединён. Гул меняется, и шаги за дверью затихают.',
      'Здесь сохранилась последняя инструкция инженера. Копия воспроизводит всё, что было внутри контура, но запись обрывается после отключения кросса. В 304 выберите то, что она не могла записать.',
    ],
  },
  exitRelease: {
    title: 'Реле выхода · 305',
    lines: [
      'Реле отвечает. Турникет переключён на внешнюю линию. Из-за двери у западной лестницы слышен дождь.',
      'Из обесточенного динамика доносится ваш голос: «Не выключайте, я ещё не вышел».',
    ],
  },
  secretMemo: {
    title: 'Записка в кладовой · 506',
    lines: [
      'Архив не умеет записывать то, что находится снаружи. Если передать плёнку по внешней линии, следующий повтор уже не сможет её изменить.',
      'При ручном сбросе сгорит единственный оригинал. Зато здание потеряет образец, по которому воссоздаёт смену.',
    ],
  },
};

const reconciliation = {title:'Результат сверки · 304',lines:[
  'Текущая смена найдена. Архив использовал ваш голос, потому что передача дежурства ещё не закончилась.',
  'Из ручных правок инженера видно: первая копия пыталась вывести человека наружу. Приказ охранять выход система добавила позже.',
  'В 313 переведите линию на выход. Перед уходом проверьте реле в 305.',
]};
const approachCues = {
  blindStart:['relay',7],
  gridPlan:['knock',6],
  gridControl:['arc',6],
  gridSeal:['creak',5],
  rewindStart:['static',6],
  noiseCheck:['knock',9],
  floorRoster:['knock',7],
  nightPhone:['ring',9],
  preflight:['relay',5],
  blackoutCause:['arc',6],
  lineTest:['arc',5],
  securityCameras:['relay',6],
  incidentTape:['relay',6],
  archiveCopy:['knock',6],
  fileRecovery:['creak',5],
  silentPhone:['ring',11],
  lineCut:['ring',8],
  mirrorGate:['stalk',5],
  roomProof:['knock',7],
  alteredPassage:['creak',7],
  safeRoom:['relay',6],
  drain:['relay',4],
  exitRelease:['arc',6],
};
const interactionSounds={routeTicket:'printer',drawer:'door',archive:'door',mirrorGate:'door',
  silentPhone:'click',roomProof:'creak',alteredPassage:'door',safeRoom:'relay'};

const options = labels => labels.map(label => ({label,value:label}));
const relaySteps = [
  ['Источник резерва', ['СЕТЬ','АВР','БЛОК'], 'АВР'],
  ['Гнездо для вставки', ['02','03','04'], '04'],
  ['Выходная шина', ['Щ-401','Щ-404','НАРУЖНАЯ ЛИНИЯ'], 'Щ-401'],
];
const bypassSteps = [
  ['Разомкнуть повтор', ['Красный','Синий','Белый'], 'Красный'],
  ['Соединить выход', ['Красный','Синий','Белый'], 'Синий'],
  ['Оставить питание записи', ['Красный','Синий','Белый'], 'Белый'],
];
const measurementDuration = 7;
const batteryWindow = 34;
const cameraClips = [
  {id:'west',label:'Западная лестница',symbol:'←',frames:[
    ['03:17:11','Человек поднимается по лестнице. Считыватель регистрирует выход.'],
    ['03:17:12','Тот же пропуск на входе. Фигура уже идёт обратно.'],
    ['03:17:13','Расстояние до камеры меньше метра. В журнале больше нет отметок.'],
  ]},
  {id:'east',label:'Восточная лестница',symbol:'→',frames:[
    ['03:17:11','Лестничный пролёт пуст.'],
    ['03:17:12','На площадке включается аварийная лампа.'],
    ['03:17:13','Лестничный пролёт остаётся пуст.'],
  ]},
  {id:'lift',label:'Лифтовая площадка',symbol:'↑',frames:[
    ['03:17:11','Кабина стоит на четвёртом этаже.'],
    ['03:17:12','Индикатор этажа гаснет.'],
    ['03:17:13','Створки остаются закрыты.'],
  ]},
];

export function createCampaign(saved, {world,ui,audio,end}) {
  let index = savedRouteIndex(saved) ?? 0;
  let secret = saved?.secret===true;
  let wiring = Number.isInteger(saved?.wiring) ? saved.wiring&3 : 0;
  let active = true;
  let cueIndex=-1;
  let liveTask=null;
  const scanner=createScanner(saved?.scan);
  const rounds=createNightRounds(saved?.rounds,{world,audio,ui});
  let contacts=contactsFrom(saved);
  let remoteTask=null;
  const cueTargets=Object.fromEntries(world.targets.filter(target=>target.type in approachCues)
    .map(target=>[target.type,target]));
  const missionTargets=world.targets.filter(target=>target.sideMission);
  const sideMissions=createSideMissions(saved?.sideMissions,{ui,audio,onComplete(target){
    target.activate?.();
    ui.checkpoint();
  }});
  const reached = name => index>stepIndex[name];
  const events = {preflight:'blackout',panel:'restore',archive:'archiveReplay',
    lineCut:'cutLine',serverRestart:'serverRestart',mirrorGate:'openMirror',
    roomProof:'alteredFloor',alteredPassage:'passageCleared',safeRoom:'refuge',drain:'drain'};
  if(reached('drawerKey'))world.targets.find(t=>t.type==='drawerKey')?.activate?.();
  if(reached('login'))world.targets.find(t=>t.type==='login')?.activate?.();

  const taskStatus = () => {
    if(remoteTask)return remoteTask;
    if(!liveTask)return null;
    return {step:liveTask.step,seconds:Math.ceil(liveTask.remaining),blocked:liveTask.blocked===true};
  };
  const room = () => route[index][1]==='rewindEnd'?rounds.room:
    taskStatus()?.step==='serverRestart'?'407':route[index][2];
  const taskLabel = task => {
    if(route[index][1]==='rewindEnd')return rounds.instruction;
    if(route[index][1]==='inspection')return rounds.inspectionLabel;
    if(route[index][1]==='blindEnd')return scanner.label;
    if(task?.step==='lineTest'){
      const instruction=task.blocked ? 'Погасите фонарь и замрите' : 'Стойте у прибора с выключенным фонарём';
      return instruction+' · '+task.seconds+' с';
    }
    if(task?.step==='serverRestart')return 'До отключения '+task.seconds+' с. Замкните ввод';
    return route[index][3];
  };
  const objective = () => taskLabel(taskStatus()) + (room()==='exit' || route[index][1]==='roomProof'?'':' · '+room());
  function read(record) {
    if(ui.read)ui.read(record);
    else ui.notify(record.lines.join(' '));
  }
  function choose(record, submit) {
    const expected=index;
    let submitted=false;
    if(ui.choose)ui.choose(record,value=>{
      if(submitted || !active || index!==expected || value==null)return;
      submitted=true;
      submit(value);
    });
  }
  function advance(target, sound='click') {
    target.activate?.();
    liveTask=null;
    remoteTask=null;
    index++;
    audio.play(sound,target,target.floor);
    const event=events[target.type];
    if(event)world.campaignEvent?.(event,target);
    ui.checkpoint();
    if(target.type!=='blindStart')ui.notify(objective());
  }
  function startMeasurement(target) {
    choose({
      title:writeups.lineTest.title,
      lines:['Выберите резервную линию по схеме в 409.',
        'Замер занимает '+measurementDuration+' секунд. Движение у прибора и свет фонаря сбивают стрелку.'],
      options:options(['Линия 02','Линия 03','Линия 04']),
    },value=>{
      if(liveTask){ui.notify(objective());return;}
      if(value!=='Линия 04'){
        audio.play('arc',target,target.floor);
        ui.notify('Нет напряжения. Сверьте номер резервной линии в схеме из 409.');
        return;
      }
      liveTask={step:'lineTest',target,remaining:measurementDuration,blocked:false,cued:false};
      audio.play('relay',target,target.floor);
      ui.notify(objective());
    });
  }
  function startRelay(target) {
    liveTask={step:'serverRestart',target,remaining:batteryWindow};
    audio.play('metal',target,target.floor);
    ui.notify(objective());
  }
  function updateTask(dt,players) {
    if(!liveTask || !Number.isFinite(dt) || dt<=0)return;
    const task=liveTask;
    const {target}=task;
    if(task.step==='lineTest'){
      const nearby=players.filter(player=>!player.hidden && !player.protected &&
        world.floorAt?.(player.y)===target.floor &&
        Math.hypot(player.x-target.x,player.z-target.z)<=2.9 &&
        world.visibleTarget?.(player,target)!==false);
      if(!nearby.length){
        liveTask=null;
        audio.play('relay',target,target.floor);
        ui.notify('Замер прерван. Вернитесь к прибору в 414 и запустите его снова.');
        return;
      }
      task.blocked=nearby.some(player=>player.moving || player.flashlight);
      if(task.blocked){task.remaining=measurementDuration;return;}
      task.remaining=Math.max(0,task.remaining-dt);
      if(!task.cued && task.remaining<=measurementDuration/2){
        task.cued=true;
        const door=world.targets.find(entry=>entry.type==='door' && entry.room===target.room);
        audio.play('knock',door??target,target.floor);
      }
      if(task.remaining===0)advance(target,'arc');
      return;
    }
    const previous=task.remaining;
    task.remaining=Math.max(0,previous-dt);
    if(task.remaining===0){
      liveTask=null;
      audio.play('relay',target,target.floor);
      ui.notify('ИБП ушёл в защиту. Перезапустите стойку в 415.');
    }else if(previous>10 && task.remaining<=10){
      const receiver=world.targets.find(entry=>entry.type==='bypass')??target;
      audio.play('arc',receiver,receiver.floor);
    }
  }
  function series(target,title,instructions,steps) {
    let cursor=0;
    const ask=()=>{
      const [label,choices,correct]=steps[cursor];
      choose({title,lines:[instructions,label],options:options(choices)},value=>{
        if(value!==correct){audio.play('click',target);ui.notify('Цепь вернулась в исходное состояние. Проверьте порядок.');return;}
        audio.play('click',target);
        if(++cursor===steps.length){
          advance(target,'relay');
          if(writeups[target.type])read(writeups[target.type]);
        }else ask();
      });
    };
    ask();
  }
  function verifyCircuit(target,lines,choices,correct,retry){
    const record=writeups[target.type];
    choose({title:record.title,lines,options:options(choices)},value=>{
      if(value!==correct){audio.play('arc',target,target.floor);ui.notify(retry);return;}
      advance(target,'arc');
      read(record);
    });
  }
  function inspectCameras(target) {
    const record = writeups.securityCameras;
    const feeds = cameraClips.map(({id,label})=>({label,value:id}));
    function selectClip(feedback) {
      choose({title:record.title,lines:[
        'Найдите запись повторного прохода. По данным журнала он произошёл в 03:17:12.',
        ...(feedback?[feedback]:[]),
      ],options:feeds},id=>{
        const clip = cameraClips.find(entry=>entry.id===id);
        if(!clip)return;
        audio.play('relay',target,target.floor);
        choose({title:clip.label,cameraFeed:clip.id,lines:[
          'Переключайте кадры по времени. Сохраните запись повторного прохода.',
        ],snapshots:[{
          caption:'Запись камеры · '+clip.label,
          slots:clip.frames.map(([mark,item])=>({mark,item,symbol:clip.symbol})),
        }],options:[
          {label:'Сохранить эту запись',value:'save'},{label:'К списку камер',value:'back'},
        ]},value=>{
          if(value==='back'){selectClip();return;}
          if(value!=='save')return;
          if(id!=='west'){selectClip('На этой записи нет повторного прохода.');return;}
          advance(target,'click');
          read(record);
        });
      });
    }
    selectClip();
  }
  function setDrainSwitch(target, flag) {
    if(route[index][1]!=='drain'){
      ui.notify(reached('drain')?'Линия уже переведена на выход.':'Сначала разрешите выход на терминале сверки в 304.');
      return;
    }
    wiring^=flag;
    target.activate?.();
    audio.play('relay',target);
    ui.checkpoint();
    const engaged=Boolean(wiring&flag);
    ui.notify(flag===1?(engaged?'Внешний разъём соединён.':'Внешний разъём отключён.')
      :(engaged?'Внутренний повтор разомкнут.':'Внутренний повтор замкнут.'));
  }
  function switchGrid(target,hint=false){
    const displayed=contacts;
    choose(gridRecord(contacts,hint),value=>{
      if(contacts!==displayed || value==='hint'){switchGrid(target,value==='hint');return;}
      if(value==='reset')contacts=initialContacts;
      else if(Number.isInteger(value) && value>=0 && value<9)contacts^=1<<value;
      else return;
      if(!lamps(contacts)){advance(target,'relay');return;}
      audio.play('click',target,target.floor);
      ui.checkpoint();
      switchGrid(target);
    });
  }
  function interact(target) {
    if(!active)return false;
    if(sideMissions.interact(target))return true;
    const {type}=target;
    if(type==='secretMemo'){
      if(!secret){secret=true;target.activate?.();ui.checkpoint();}
      read(writeups.secretMemo);
      return true;
    }
    if(type==='drainFeed' || type==='drainLoop'){
      setDrainSwitch(target,type==='drainFeed'?1:2);
      return true;
    }
    if(type==='bypass' && liveTask?.step==='serverRestart'){
      const {target:server}=liveTask;
      audio.play('relay',target,target.floor);
      advance(server,'relay');
      return true;
    }
    if(!Object.hasOwn(stepIndex,type))return false;
    if(type!==route[index][1]){
      if(type==='panel' && reached('panel'))return false;
      if(reached(type) && writeups[type])read(writeups[type]);
      else ui.notify(reached(type)?'Этот пункт обхода уже выполнен.':objective());
      return true;
    }
    switch(type){
      case 'rewindEnd':
        if(!rounds.ready){ui.notify(objective());break;}
        advance(target,'relay');
        read(writeups.rewindEnd);
        break;
      case 'inspection':
        ui.notify(objective());
        break;
      case 'blindEnd':
        if(!scanner.complete){ui.notify('Нужны две остановки. Идите на зелёный, замрите на красный. Фонарь выключите.');break;}
        advance(target,'relay');
        read(writeups.blindEnd);
        break;
      case 'gridControl':
        switchGrid(target);
        break;
      case 'blackoutCause':
        verifyCircuit(target,[
          '03:17:12 • Архив отправил команду размыкания. 03:17:13 • Защита попыталась запустить резерв. Следов нагрева на вводе нет.',
          'Что стало первой причиной отключения?',
        ],['Перегрев ввода','Ручная команда архива','Сбой защитного автомата'],
        'Ручная команда архива','Защита сработала позже. Сверьте время команд в регистраторе.');
        break;
      case 'panel':
        series(target,'Аварийный щит · 401','Используйте схему из 409. Неверное переключение сбрасывает цепь.',relaySteps);
        break;
      case 'securityCameras':
        inspectCameras(target);
        break;
      case 'fileRecovery':
        verifyCircuit(target,[
          'В резервной картотеке осталось три папки. В бумажном журнале из 508 есть точное описание нужного дела.',
          'На местной копии отметки нет. Какую папку взять?',
        ],['Пломба С-17, входящий 04','Пломба С-17, без входящего','Пломба С-12, без входящего'],
        'Пломба С-17, без входящего','Обе отметки должны совпасть. Откройте бумажный журнал в журнале смены.');
        break;
      case 'lineTest':
        if(liveTask)ui.notify(objective());
        else startMeasurement(target);
        break;
      case 'cabinet': {
        let submitted=false;
        ui.code('Шкаф 403 · код дежурного',value=>{
          if(submitted || !active || value==null || route[index][1]!=='cabinet')return;
          submitted=true;
          if(String(value).trim()!=='0317'){ui.notify('Неверный код. Проверьте журнал проходов в 500.');return;}
          advance(target,'door');
          read({title:'Чужой пропуск · 403',lines:[
            'Внутри шкафа висит пальто. В кармане звенят ключи, хотя ткань не шевелится.',
            'На пропуске над вашей фотографией написано «Если услышишь ключи, спрячься под соседним столом. Не выходи, даже если он заглянет под него».',
          ]});
        });
        break;
      }
      case 'bypass':
        series(target,'Обходной контур · 407','Сверьте назначение проводов по маркировке кросса из 412.',bypassSteps);
        break;
      case 'decodeTerminal':
        verifyCircuit(target,[
          'Последний пакет диспетчера: 42 · 35 · 68.',
          'Проверочный пакет при запуске. Передано 12 · 07. Принято 21 · 70.',
          'Таблица команд. 24 — ИБП, 35 — журнал, 53 — диски, 68 — диагностика, 86 — сеть.',
        ],['СЕТЬ → ДИСКИ → ИБП','ИБП → СЕТЬ → ДИСКИ','ИБП → ДИСКИ → СЕТЬ'],
        'ИБП → ДИСКИ → СЕТЬ','Сравните переданный и принятый проверочные пакеты.');
        break;
      case 'serverRestart':
        if(liveTask)ui.notify(objective());
        else startRelay(target);
        break;
      case 'reconcile':
        choose({title:'Сверка текущей смены · 304',
          lines:['Изолируйте сигнал живой смены. Старая копия воспроизводит любое событие из архива, включая звонки и проходы.'],
          options:options(['Запись прохода 03:17','Входящий звонок 306','Удар грома после отключения кросса'])},value=>{
          if(value!=='Удар грома после отключения кросса'){
            ui.notify('Этот сигнал уже есть в архиве. Кассета записывала события только внутри офиса.');return;
          }
          advance(target,'relay');
          read(reconciliation);
        });
        break;
      case 'drain':
        if(wiring===3)advance(target,'relay');
        else read({title:'Контроль линии · 313',lines:[
          'Чтобы удержать выход открытым, соедините внешний разъём и разомкните внутренний повтор. Оба рычага находятся в этом помещении.',
          'Внешняя линия: '+(wiring&1?'соединена':'разомкнута'),
          'Внутренний повтор: '+(wiring&2?'разомкнут':'замкнут'),
        ]});
        break;
      case 'exitRelease':
        verifyCircuit(target,['На реле два положения. Внутренний повтор возвращает сигнал в здание. Внешняя линия ведёт к выходу.'],
          ['Внутренний повтор','Внешняя линия'],'Внешняя линия','Реле не открылось. Выберите линию, которая ведёт наружу.');
        break;
      case 'exit':
        choose({title:'Выход · ручное завершение',
          lines:['Здание пропустит одну смену. У вас оригинал кассеты и подключённая наружная линия.',
            'Сброс уничтожит запись. Передача вынесет запись из контура и оставит свидетельство о том, что случилось.'],
          options:[{label:'Погасить контур и выйти',value:'erase'},{label:'Передать запись наружу и выйти',value:'send'}]},value=>{
          if(value==='erase')end('Тишина',
            'Плёнка сгорает. За турникетом гаснет свет, и голос из трубки обрывается на полуслове. Снаружи вы впервые видите, как на часах проходит минута. Позже никто в офисе не найдёт записи этой смены.');
          if(value==='send')end('Внешняя линия',
            'На улице телефон принимает файл с отметкой текущего времени. Вместе с плёнкой наружу вышел голос копии. Он произносит ваше сообщение дословно и впервые замолкает там, где в записи должен быть повтор.');
        });
        break;
      default:
        advance(target,interactionSounds[type]??'click');
        if(writeups[type])read(writeups[type]);
        if(type==='archiveCopy')ui.shock?.(target.floor);
    }
    return true;
  }
  return {
    interact, objective,
    sync(state){
      const current=savedRouteIndex(state);
      if(current===undefined)return;
      index=current;
      scanner.sync(state.scan);
      rounds.restore(state.rounds);
      contacts=contactsFrom(state);
      secret=state.secret===true;
      wiring=state.wiring&3;
      sideMissions.sync(state.sideMissions);
      const task=state.task;
      remoteTask=task?.step===route[index][1] && ['lineTest','serverRestart'].includes(task.step) &&
        Number.isInteger(task.seconds) && task.seconds>0 && task.seconds<=batteryWindow
        ?{step:task.step,seconds:task.seconds,blocked:task.blocked===true}:null;
    },
    update(player,hidden,{dt,players=[{...player,hidden}]}={}) {
      updateTask(dt,players);
      if(dt>0 && route[index][1]==='rewindEnd')rounds.rewind(dt,players);
      if(dt>0 && route[index][1]==='inspection' && rounds.inspection(dt,players)){
        advance({type:'inspection',floor:4,x:40,y:4.7,z:15.35},'door');
        if(hidden && world.roomAt?.(player)==='403')
          ui.notify('Обходчик ушёл. Нажмите E, чтобы выбраться из-под стола.');
      }
      if(route[index][1]==='blindEnd' && !scanner.complete){
        const sensor=cueTargets.blindStart;
        const nearby=players.filter(p=>!p.hidden && !p.protected && world.floorAt(p.y)===5 &&
          p.x>=27 && p.x<=47 && p.z>=24 && p.z<=30.5);
        const samples=scanner.samples;
        scanner.update(dt,nearby,sound=>audio.play(sound,sensor,5));
        if(scanner.samples>samples)ui.checkpoint();
      }
      if(hidden || cueIndex===index)return;
      const step=route[index][1];
      const target=cueTargets[step];
      if(!target || Math.abs(target.y-player.y)>2.35)return;
      const [sound,radius]=approachCues[step];
      if(Math.hypot(target.x-player.x,target.z-player.z)>radius)return;
      cueIndex=index;
      audio.play(sound,target,target.floor);
    },
    get room(){return room();},
    get objectiveType(){return route[index][1];},
    get stagedEncounter(){
      if(this.objectiveType==='rewindEnd')return {actor:rounds.copy};
      if(this.objectiveType==='inspection')return {actor:rounds.inspector()};
      return null;
    },
    get mainObjectives(){
      const task=taskStatus();
      return route.map(([chapter,type,destination,label],position)=>({
        chapter,type,room:position===index ? room() : destination,
        label:position===index ? taskLabel(task) : label,
        completed:position<index,current:position===index,
      }));
    },
    get environment(){
      return {
        afterBlackout:reached('preflight'),
        ...(route[index][1]==='inspection'?{inspection:true}:{}),
        ...(route[index][1]==='rewindEnd' && !rounds.ready?{rewindX:rounds.copy.x,mark:rounds.mark}:{}),
        ...(route[index][1]==='gridControl'?{gridMask:lamps(contacts)}:{}),
        ...(route[index][1]==='blindEnd'?{scanning:scanner.scanning}:{}),
        revealed:reached('mirrorGate'),altered:route[index][1]==='alteredPassage',
        refuge:index>=stepIndex.safeRoom,reserve:reached('panel') && !reached('serverRestart')};
    },
    get phase(){return [1,2,3,3,4,4,5][this.chapter-1];},
    get chapterCount(){return chapters.length;},
    get chapter(){return route[index][0];},
    get chapterTitle(){return chapters[route[index][0]-1];},
    get power(){return reached('panel');},
    get officeLit(){return route[index][0]===1 || reached('panel');},
    get stage(){
      for(const [name,value] of [['drain',5],['cabinet',4],['terminal',3],['panel',2],['drawer',1]]){
        if(reached(name))return value;
      }
      return 0;
    },
    get inventory(){
      const items=[];
      if(reached('drawerKey'))items.push('Ключ с биркой «301»');
      if(reached('drawer') && !reached('panel'))items.push('Запасной предохранитель');
      if(reached('diagram'))items.push('Схема резерва · АВР → 04 → Щ-401');
      if(reached('login'))items.push('Карточка оператора');
      if(reached('terminal'))items.push('Журнал проходов · 0317');
      if(reached('fileRecovery'))items.push('Изъятое дело · пломба С-17');
      if(reached('archive'))items.push(this.objectiveType==='rewindEnd'?'Кассета в проекторе 504':'Оригинал кассеты ночного обхода');
      if(reached('cabinet'))items.push('Пропуск дежурного');
      if(reached('lineCut'))items.push('Маркировка кросса · красный / синий / белый');
      if(secret)items.push('Записка о наружной линии');
      return items;
    },
    get casebook(){
      const records=[];
      for(const [,name] of route){
        if(!reached(name))break;
        const record=name==='reconcile'?reconciliation:writeups[name];
        if(record)records.push(record);
      }
      if(secret)records.push(writeups.secretMemo);
      return [...records,...sideMissions.completed];
    },
    get sideObjectives(){
      const completed=new Set(sideMissions.serialize());
      return missionTargets.map(({type,label,room,floor})=>({label,room,floor,completed:completed.has(type)}));
    },
    serialize(){
      const state={routeVersion:2,step:route[index][1],secret,wiring};
      if(state.step==='rewindEnd')state.rounds=rounds.snapshot();
      if(state.step==='blindEnd')state.scan=scanner.serialize();
      if(state.step==='gridControl')state.contacts=contacts;
      const completed=sideMissions.serialize();
      if(completed.length)state.sideMissions=completed;
      return state;
    },
    networkState(){
      const state=this.serialize(), task=taskStatus();
      if(state.step==='inspection')state.rounds=rounds.snapshot();
      if(task)state.task=task;
      return state;
    },
    dispose(){active=false;sideMissions.dispose();},
  };
}
