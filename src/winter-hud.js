import {blocks,stations} from './winter-district-plan.js';
import {chapters,trail,clues,reach} from './winter-night.js';

function drawMap(canvas,s){
  const c=canvas.getContext('2d'),d=s.district,p=s.player;
  c.setTransform(4,0,0,4,500,440);
  c.fillStyle='#ded9be';c.fillRect(-125,-110,250,220);
  c.strokeStyle='#c8c6ae';c.lineWidth=.25;
  c.beginPath();
  for(let i=-120;i<=120;i+=10){
    c.moveTo(i,-110);c.lineTo(i,110);c.moveTo(-125,i);c.lineTo(125,i);
  }
  c.stroke();
  for(const b of blocks){
    if(b.kind==='tree')continue;
    c.fillStyle=b.kind==='van'?'#ad8146':b.kind==='fence'?'#453e34':'#889082';
    const w=Math.max(.85,b.w),h=Math.max(.85,b.d);
    c.fillRect(b.x-w/2,b.z-h/2,w,h);
  }
  const dot=(pos,r,color)=>{
    c.beginPath();c.arc(pos.x,pos.z,r,0,2*Math.PI);c.fillStyle=color;c.fill();
  };
  for(const t of stations)dot(t,1.3,'#454e45');
  const goal=trail[d.index];
  c.beginPath();c.moveTo(p.x,p.z);
  for(const n of d.route.slice(1))c.lineTo(n.x,n.z);
  c.lineTo(goal.x,goal.z);
  c.strokeStyle='#a2392b';c.lineWidth=1.2;c.setLineDash([2,1]);c.stroke();c.setLineDash([]);
  dot(goal,4.2,'#fff6d8');dot(goal,3,'#a2392b');
  c.font='bold 6px monospace';c.textAlign=goal.x>0?'right':'left';
  const x=goal.x+(goal.x>0?-6:6);
  c.strokeStyle='#ded9be';c.lineWidth=2;c.strokeText(goal.name,x,goal.z+2);
  c.fillText(goal.name,x,goal.z+2);
  dot(p,4,'#fff6d8');dot(p,3,'#134b72');
  c.translate(p.x,p.z);c.rotate(-p.yaw);
  c.beginPath();c.moveTo(0,-8);c.lineTo(3,-2);c.lineTo(-3,-2);c.fill();
}

export function createDistrictHUD(hud,text){
  hud.insertAdjacentHTML('beforeend',`
    <div id="bearing" hidden><span>↑</span><b id="bearing-distance"></b><small>M · карта</small><i></i></div>
    <div id="atlas" class="night-overlay" hidden>
      <article>
        <canvas width="1000" height="880" aria-label="План Сосновки с маршрутом"></canvas>
        <section>
          <small id="sheet"></small>
          <h2 id="destination"></h2>
          <p id="log"></p>
          <p id="finds"></p>
          <small>● Вы　 <strong>● Цель</strong>　 <em>▬ Фургон</em></small>
          <p>За углом погасите фонарь и крадитесь. У фургонов ищите улики.</p>
          <small>M / E　Свернуть карту</small>
        </section>
      </article>
    </div>
    <div id="terminal" class="night-overlay" hidden>
      <section>
        <small id="terminal-place"></small>
        <h2 id="terminal-title"></h2>
        <p id="instruction"></p>
        <pre id="screen"></pre>
        <div id="feedback" role="status"></div>
        <div id="binding"></div>
        <small>E　Отойти</small>
      </section>
    </div>`);
  const bearing=hud.querySelector('#bearing'),atlas=hud.querySelector('#atlas'),terminal=hud.querySelector('#terminal');
  const arrow=bearing.querySelector('span'),bar=bearing.querySelector('i');
  return s=>{
    const d=s.phase==='district'?s.district:null;
    terminal.hidden=!d?.open;
    bearing.hidden=!d||d.map||d.open||!!d.signal;
    if(d?.map && atlas.hidden){
      drawMap(atlas.querySelector('canvas'),s);
      text('sheet','Сосновка　/　'+(d.index+1)+' из '+trail.length);
      text('destination',trail[d.index].name);
      text('log',trail[d.index].story);
      text('finds','Улики '+d.evidence.length+'/3　'+(clues[d.evidence.length-1]??''));
    }
    atlas.hidden=!d?.map;
    if(!d)return;
    const goal=trail[d.index],p=s.player;
    text('location',(goal.chapter+1)+' / '+chapters[goal.chapter]+'　·　'+(d.index+1)+' из '+trail.length);
    if(d.open){
      const v=d.device.view();
      text('terminal-place',goal.name);
      text('terminal-title',v.title);
      text('instruction',v.instruction);
      text('screen',v.lines.join('\n'));
      text('feedback',v.status);
      text('binding',v.hint);
    }else if(!bearing.hidden){
      const w=d.waypoint;
      arrow.style.transform='rotate('+(p.yaw-Math.atan2(p.x-w.x,p.z-w.z))+'rad)';
      arrow.hidden=d.distance<reach;
      text('bearing-distance',d.distance<reach?'На месте':Math.ceil(d.distance)+' м');
      bar.style.transform='scaleX('+s.effort+')';
      bar.style.background=d.resting?'#ff9379':'#ffda99';
    }
  };
}
