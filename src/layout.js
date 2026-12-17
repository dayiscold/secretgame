// Local coordinates are in metres. The top of each supplied oblique plan is north (-z).
const rect = (x0,z0,x1,z1) => [[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
const standardHalls = () => [
  rect(24.5,18.5,27,42), rect(47,18.5,49.5,42), rect(27,39.5,47,42),
  rect(51,4,53,16), rect(27,28.5,47,30.5), rect(27,34,47,36),
  rect(51.5,19,54,30.86),
  rect(49.5,30.86,64,33), rect(49.5,39.5,68,42)
];
const west = {id:'west',x:22.5,z:31.1};
const east = {id:'east',x:66,z:31.1};
const arc = [[53,2],[53.35,.20],[54.16,-1.51],[55.6,-3.05],[57.5,-4.17],
  [59.55,-4.65],[61.45,-4.52],[63.25,-3.83],[64.88,-2.62],[66.25,-.85],
  [67.22,1.51],[67.8,4.14],[68,6.84]];
const caps = {
  3: [['306',0,11],['305',11,22],['304',22,33],['303',33,44],['302',44,51]],
  4: [['407',0,11],['406',11,21],['405',21,36],['403',36,44],['404',44,51]],
  5: [['504',10,20],['503',20,29],['502',29,40],['501',40,51]]
};
function floor(number) {
  const rooms = [], halls = standardHalls(), areas = [];
  const add = (id,poly,door,side,kind='office',label=id) => {
    rooms.push({id,label,poly,door,side,kind});
  };
  function room(id,x0,z0,x1,z1,side='N',kind='office',label=id,along=null) {
    const x=along??(x0+x1)/2,z=along??(z0+z1)/2;
    const door={N:[x,z0],S:[x,z1],W:[x0,z],E:[x1,z]}[side];
    add(id,rect(x0,z0,x1,z1),door,side,kind,label);
  }

  halls.push(rect(number===5?10:0,16,number===3?53:number===4?54:68,18.5));
  // The side passage terminates at the entrance to the rounded corner suite.
  halls.push(rect(51,0,53,4));
  for (const [id,left,right] of caps[number]) {
    const top = left>=20 && right<=44 ? -1.7 : 0;
    room(id,left,top,right,16,'S');
  }
  if(number===3) {
    add('301',[...arc,[68,21],[64,21],[64,29],[54,29],[54,19],[53,19]],[53,10],'W');
  } else {
    add(number===4?'400':'500',[...arc,[68,8.5],[53,8.5]],[53,5.9],'W');
    room(number===4?'402':'513',53,8.5,68,16,number===4?'W':'S');
  }

  if(number===3) {
    room('3-west',0,18.5,10,31.9,'N','office','Западное крыло');
    room('307',10,18.5,24.5,22,'S','service','307',16);
    halls.push(rect(10,22,20.5,24),rect(18.5,24,20.5,32.2),rect(10,32.2,24.5,34.2));
    room('3-west-store',10,24,18.5,32.2,'E','service','Кладовая');
    room('308',10,34.2,24.5,38.8,'E');
    room('309',10,38.8,24.5,44,'E','office','309',40.8);
  } else if(number===4) {
    room('408',0,18.5,10,22.7,'N');
    room('409',0,22.7,14,31.9,'E');
    room('410',14,18.5,24.5,22,'N');
    halls.push(rect(14,22,20.5,32.2),rect(10,32.2,24.5,34.2));
    room('411',10,34.2,24.5,37.4,'E','service');
    room('412',10,37.4,24.5,44,'E','office','412',40);
    halls.push(rect(10,18.5,14,22.7));
  } else {
    add('505',[[0,0],[10,0],[10,18.5],[24.5,18.5],[24.5,22],[20.5,22],[20.5,26],[0,26]],[14.5,18.5],'N');
    room('506',5,26,18.5,31.9,'E','service');
    room('506-annex',0,26,5,31.9,'E','service','Кладовая резерва');
    Object.assign(rooms.at(-1),{secret:true,secondaryEntrance:true});
    halls.push(rect(18.5,26,20.5,32.2),rect(10,32.2,24.5,34.2));
    room('507',10,34.2,24.5,44,'E','office','507',38.9);
  }
  // Two smaller passages open onto both long sides of the central service block.
  const bands = number===3 ? [
    [['318',27,34],['323-n',34,39],['317',39,47]],
    [['319',27,33],['320',33,38],['316',38,47]],
    [['322',27,31],['321',31,35],['323',35,40],['325',40,47]]
  ] : number===4 ? [
    [['418',27,32],['417',32,40],['416',40,47]],
    [['419',27,31],['420',31,35],['423',35,43],['426',43,47]],
    [['422',27,31],['421',31,35],['424',35,43],['425',43,47]]
  ] : [
    [['515',27,39],['514',39,47]],
    [['524',27,37],['518',37,47]],
    [['521',27,30.3],['522',30.3,33.6],['523',33.6,37],['520',37,41],['519',41,47]]
  ];
  if(number===5){
    room('516',27,24,39,28.5,'S');
    room('517',39,24,47,28.5,'S');
  }
  const spans=[[18.5,number===5?24:28.5,'N'],[30.5,34,'N'],[36,39.5,'S']];
  bands.forEach((band,i)=>band.forEach(([id,a,b])=>{
    const [z0,z1,side]=spans[i];
    room(id,a,z0,b,z1,side,i===0 && b-a>=5?'office':'service',id==='323-n'?'323':id);
  }));
  // Lift bank and lobby sit immediately east of the central longitudinal aisle.
  halls.push(rect(49.5,18.5,number===3?53:number===4?54:68,19),
    rect(49.5,28,51.5,30.86),rect(54,29,64,30.86));
  if(number===5) halls.push(rect(54,19,68,21));
  if(number===4) {
    add('401',[[54,16],[68,16],[68,22.02],[64,22.02],[64,29],[54,29]],[54,23.2],'W');
    room('4-east',49.5,33,68,39.5,'N','office','Учебный зал',57);
    areas.push({id:'429',label:'429',poly:rect(47,16,54,18.5)});
  } else {
    room(number===3?'313-b':'512',54,33,68,39.5,'N','office',number===3?'313':'512',58);
    room(number===3?'314':'5-lobby',49.5,33,54,39.5,'W','service',number===3?'314':'Подсобная');
  }
  if(number===5) {
    halls.push(rect(54,21,64,29));
    areas.push({id:'527',label:'527',poly:rect(47,16,55,18.5)});
  }
  if(number===5) halls.push(rect(49.5,19,51.5,22.5));
  else room(number===3?'324':'428',49.5,19,51.5,22.5,'W','service');
  room(number===3?'315':number===4?'427':'525',49.5,25,51.5,28,'W','service');
  const south=number===3?[['311',34,46],['312',46,56],['313',56,68]]:
    number===4?[['414',34,46],['415',46,68]]:[['509',34,46],['510',46,68]];
  room(number===3?'310':number===4?'413':'508',24.5,42,34,44,'N','service');
  south.forEach(([id,a,b])=>room(id,a,42,b,50,'N'));
  // Secondary entrances make the largest suites part of a loop through the wing.
  // These openings are a gameplay reconstruction, since the photos do not locate them.
  const secondary = {
    3: { room:'301', door:[59,29], side:'S' },
    4: { room:'401', door:[59,29], side:'S' },
    5: { room:'505', door:[24.5,20.2], side:'E' },
  }[number];
  rooms.find(room=>room.id===secondary.room).extraDoors=[{door:secondary.door,side:secondary.side}];
  return {rooms,halls,areas,stairs:[{...west},{...east}],lift:{x:49.5,z:23.75,side:'W'},
    spawn:{x:49.4,z:17.45},exit:{x:23.1,z:31.96,side:'N'},exteriorProbes:[[1,43],[67.5,-4.1]]};
}

export const floors = Object.fromEntries([3,4,5].map(number=>[number,floor(number)]));
