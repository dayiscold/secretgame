import * as THREE from 'three';

// Horizontal sections of a moulded shell. Section dimensions are half widths
// in metres. The forward axis points towards the desk (+Z).
function shell(){
  const positions=[],indices=[],uv=[];
  function loft(rows,xOffset=0,steps=16,power=.53,bend=null){
    const start=positions.length/3;
    const signed=n=>Math.sign(n)*Math.abs(n)**power;
    for(const [row,[y,rx,depth,offset]] of rows.entries()){
      for(let j=0;j<steps;j++){
        const a=j*Math.PI*2/steps;
        const u=signed(Math.cos(a)), v=signed(Math.sin(a));
        const [dy,dz]=bend?bend(u,v,y):[0,0];
        const z=offset+v*depth+dz;
        const x=xOffset+u*rx;
        positions.push(x,y+dy,z);
        uv.push(x*2,(y+dy+z)*2);
        if(!row)continue;
        const a0=start+(row-1)*steps+j, a1=start+(row-1)*steps+(j+1)%steps;
        indices.push(a0,a0+steps,a1,a1,a0+steps,a1+steps);
      }
    }
    const end=start+(rows.length-1)*steps;
    for(let i=1;i<steps-1;i++){
      indices.push(start,start+i,start+i+1,end,end+i+1,end+i);
    }
  }
  function finish(){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  return {loft,finish};
}

export function chairParts(){
  const cushion=shell(),frame=shell();
  cushion.loft([
    [.456,.194,.177,.012],[.47,.229,.211,.014],[.49,.239,.22,.014],
    [.511,.233,.218,.014],[.524,.206,.198,.016],[.529,.139,.135,.021],
  ],0,20,.47,(u,v)=>[.018*u*u-.009*v*v,.007*u*u]);
  // The lumbar pad leans forward, the sides curl around the shoulders.
  const wrap=(u,v,y)=>[-.021*u*u,.049*u*u+.012*Math.sin((y-.58)*15)];
  cushion.loft([
    [.591,.142,.019,-.204],[.612,.185,.032,-.202],[.694,.197,.038,-.197],
    [.741,.189,.027,-.204],[.754,.188,.024,-.209],[.77,.191,.033,-.212],
    [.90,.21,.036,-.236],[.985,.20,.034,-.262],[1.022,.177,.028,-.269],
    [1.035,.13,.017,-.268],
  ],0,20,.58,wrap);
  frame.loft([[.421,.11,.115,0],[.433,.197,.174,.011],[.457,.23,.203,.01],[.47,.223,.201,.01]]);
  frame.loft([
    [.58,.119,.012,-.232],[.604,.179,.019,-.228],[.695,.19,.018,-.228],
    [.776,.184,.018,-.242],[.909,.202,.019,-.266],[1.01,.176,.015,-.292],
    [1.034,.112,.012,-.294],
  ],0,16,.6,wrap);
  frame.loft([[.377,.042,.034,-.025],[.40,.045,.095,-.112],[.44,.038,.045,-.208],
    [.56,.033,.024,-.244],[.635,.051,.021,-.245],[.73,.064,.017,-.254]],0,10);
  for(const s of [-1,1]){
    frame.loft([[.391,.045,.033,-.053],[.407,.062,.047,-.053],[.436,.05,.046,-.053]],s*.199,8);
    frame.loft([[.399,.014,.026,-.058],[.435,.019,.041,-.052],[.558,.014,.027,-.032],
      [.65,.015,.037,-.019]],s*.258,8);
    frame.loft([[.639,.021,.099,-.003],[.651,.034,.127,0],[.669,.035,.126,0],
      [.681,.027,.119,0]],s*.258,12,.54,(u,v)=>[.008*v*v,0]);
  }
  const coat=shell();
  // Cloth hanging over the backrest. Fold amplitudes grow towards the hem.
  const folds=(u,v,y)=>{
    const fall=Math.min(1,(1.08-y)*3);
    return [-u*u*.025+fall*u*.035,.03*u*u+fall*(.012*Math.sin(13*u+3*y)+.006*Math.sin(25*u))];
  };
  coat.loft([
    [.593,.181,.009,-.36],[.727,.168,.012,-.353],[.91,.176,.014,-.34],
    [1.01,.184,.023,-.34],[1.048,.164,.035,-.315],[1.069,.127,.041,-.279],
  ],-.033,28,.74,folds);
  coat.loft([[.795,.155,.01,-.153],[.89,.163,.012,-.165],[.98,.177,.019,-.192],
    [1.036,.163,.023,-.212],[1.069,.127,.041,-.267]],-.033,22,.73,folds);
  coat.loft([[.503,.032,.039,-.342],[.54,.038,.045,-.341],[.667,.046,.048,-.32],
    [.84,.055,.061,-.29],[.96,.06,.076,-.26],[1.036,.048,.045,-.252]],-.194,10,.75);
  return {frame:frame.finish(),cushion:cushion.finish(),coat:coat.finish()};
}
