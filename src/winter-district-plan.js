// The rear gate of Valya's kiosk opens onto the service road behind Lesnaya.
export const gate={x:-110,z:94};
export const stations=[
  ['post',-96,-68,'Почта', 'phone'],
  ['sub',63,-94,'ТП № 6','power'],
  ['studio',104,65,'Радиоузел','radio'],
  ['clinic',-50,93,'Медпункт','lock'],
  ['school',-66,-58,'Школа № 1','map'],
  ['fleet',104,-35,'Автобаза','tape'],
  ['bay',-32,68,'Бокс № 3','lock'],
  ['tower',-113,-35,'Ретранслятор','radio'],
  ['cross',38,-65,'Переезд','power'],
  ['boiler',79,91,'Котельная','phone'],
  ['store',-95,33,'Сельпо','tape'],
  ['shelter',-18,-94,'Убежище','map'],
  ['pump',111,7,'Насосная','power'],
  ['shed',-64,5,'Гараж № 17','lock'],
  ['bus',63,65,'Автостанция','radio']
].map(([id,x,z,name,device])=>({id,x,z,name,device}));

export const blocks=[];
function add(kind,x,z,w,d,h){blocks.push({x,z,w,d,h,kind});}
for(const [kind,x,z,w,d,h] of [
  ['shop',-113,99,7,4,3.2],
  ['shop',-98,-78,29,14,4],['shed',57,-84,22,12,4],['house',95,52,34,18,15],
  ['shop',-53,82,34,14,4],['school',-62,-75,35,25,11],['garage',93,-50,34,20,5],
  ['garage',-23,57,38,14,4],['shed',-102,-36,14,18,4],['shed',44,-53,18,14,4],
  ['boiler',75,81,21,14,7],['shop',-91,21,30,17,5],['house',-11,-81,39,17,15],
  ['boiler',97,5,21,17,5],['garage',-58,-6,26,15,4],['bus',48,78,25,18,5],
  ['house',-86,72,17,42,15],['house',-60,41,17,36,12],['house',7,83,17,30,15],
  ['house',11,-46,17,34,15],['house',-42,-36,49,13,15],['house',-5,21,51,13,15],
  ['school',52,24,34,21,8],['garage',-22,-10,17,20,4],['garage',70,-22,13,33,4],
  ['house',25,-9,45,14,15],['garage',13,45,21,12,4],['garage',104,85,16,19,4],
  ['fence',-95,-10,33,.3,2],['fence',-11,-46,.3,27,2],['fence',61,-48,.3,23,2],
  ['fence',40,53,33,.3,2],['fence',-30,39,27,.3,2],['fence',-87,45,25,.3,2],
  ['fence',81,-76,24,.3,2],['fence',-47,-95,.3,16,2],['fence',85,23,26,.3,2],
  ['fence',-82,-53,.3,19,2],['fence',-3,-25,19,.3,2],['fence',-106,62,.3,25,2],
])add(kind,x,z,w,d,h);
for(const [x,z] of [[-90,97],[45,61],[-77,-22],[-47,12],[30,-34],[95,-23],[64,2],[-29,-57],[11,-97],[39,94],[1,55],[-108,4],[104,34],[-92,-94],[-7,6],[9,9],[-65,64]])add('van',x,z,5,2.4,2.3);

export function passable(x,z,r=.25){
  return Math.abs(x)<=120-r && Math.abs(z)<=105-r &&
    !blocks.some(b=>Math.abs(x-b.x)<b.w/2+r && Math.abs(z-b.z)<b.d/2+r) &&
    !stations.some(p=>Math.abs(p.x-x)<r+.4 && Math.abs(p.z-z)<r+.4);
}
let seed=1998;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
for(let i=0;i<200;i++){
  const x=rnd()*232-116,z=rnd()*202-101;
  if(passable(x,z,3.8) && Math.hypot(x-gate.x,z-gate.z)>5)add('tree',x,z,.56,.56,6+rnd()*6);
}
