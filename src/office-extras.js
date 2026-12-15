// All four props share the clear near-right corner of the first workstation.
export function furnishExtras({room, box, point}) {
  const x = -.87, z = .7, top = .773;
  if (room === '304' || room === '414') {
    box(x,top+.035,z,.45,.07,.33,'frame');
    box(x,top+.09,z+.01,.40,.06,.29,'binderWine');
    // Recessed AA bays, contacts, and two charge indicators on the control strip.
    for (const offset of [-.11,-.025]) {
      box(x+offset,top+.125,z,.068,.018,.223,'black');
      box(x+offset,top+.144,z,.048,.045,.174,'metal');
      box(x+offset,top+.146,z-.096,.029,.024,.021,'metal');
    }
    for (let i=0;i<2;i++) box(x+.114+i*.038,top+.124,z-.075,.022,.012,.024,'green');
    box(x+.138,top+.123,z+.043,.069,.015,.073,'red');
    box(x+.18,top+.019,z+.215,.029,.033,.15,'black');
    point('charger','Зарядить фонарь',x,top+.14,z-.15);
  } else if (room === '312' || room === '415' || room === '509') {
    box(x,top+.035,z,.39,.07,.28,'black');
    box(x+.028,top+.078,z+.012,.29,.035,.231,'plastic');
    box(x+.065,top+.099,z+.081,.16,.012,.046,'green');
    for (let row=0;row<4;row++) {
      for (let col=0;col<3;col++) {
        box(x+.018+col*.045,top+.102,z+.034-row*.033,.031,.015,.022,'black');
      }
    }
    box(x-.113,top+.151,z,.052,.054,.21,'frame');
    for (const end of [-.096,.096]) box(x-.115,top+.124,z+end,.091,.077,.068,'frame');
    for (let i=0;i<7;i++) {
      box(x-.173-i*.008,top+.015,z+.10+(i%2)*.012,.013,.013,.025,'black');
    }
    point('diversion','Вызвать внутренний номер',x,top+.13,z-.14);
  }
}
