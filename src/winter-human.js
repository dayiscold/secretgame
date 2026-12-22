import {Color,MathUtils} from 'three';

const {PI,sin,cos,abs,sqrt,max}=Math;
const {lerp,clamp,smoothstep:step}=MathUtils;
const tau=2*PI;
const g=(x,w)=>Math.exp(-((x/w)**2));
const spot=(x,y,w,h)=>g(x,w)*g(y,h);

// Millimetres around the head pivot. Sections describe jaw, malar arch,
// temples and cranium separately. Front patches share the same skin depth.
export function makePortrait({skin,cloth,eye,gloss},head,male,visitor=false){
  const skinTone=new Color(male?0xc2a795:0xd9aa92);
  const c=new Color(),shade=new Color(0x482d29),lip=new Color(male?0x80483e:0xa55447);
  const hair=male?0x413731:0x583322;
  const section=[
    [-116,3,7,46],[-113,22,32,31],[-102,38,53,24],[-89,51,67,17],
    [-71,62,76,10],[-49,69,83,4],[-26,73,91,-2],[-16,76,92,-2],
    [5,74,96,-7],[20,75,99,-8],[40,78,100,-9],[64,75,97,-11],
    [86,65,84,-11],[105,45,61,-12],[117,22,30,-12],[120,.5,.5,-12]
  ];
  function profile(y){
    let i=1;
    while(i<section.length-1 && y>section[i][0])i++;
    const [y0,rx,rz,z]=section[i-1],[y1,a,b,d]=section[i];
    const t=clamp((y-y0)/(y1-y0),0,1);
    const jaw=g(y+67,41);
    return [lerp(rx,a,t)*(male?1+.047*jaw:.97-.081*jaw),lerp(rz,b,t),lerp(z,d,t)];
  }
  const span=31.6,cy=s=>7+1.1*s;
  const frown=(a,y)=>y-23-(male?.08:.14)*(a-30)+.01*(a-35)**2;
  const fold=(a,y)=>a-14+.45*(y+26)-1.4*sin(y*.096);
  const bend=y=>male?2*g(y+10,18)-1:0;
  const chin=(x,y)=>spot(x,y+94,23,14);
  function features(x,y){
    const a=abs(x), dx=a-span, dy=y-cy(Math.sign(x)),nx=x-bend(y);
    return -9.6*spot(dx,dy,19,12)+(male?5.4:3)*spot(dx,frown(a,y),27,8)
      +2*spot(dx,dy+11-.013*dx*dx,17,5)-1.4*spot(dx,dy+17-.015*dx*dx,17,3)
      +4.3*spot(a-45,y+13,22,18)-(male?4:1)*spot(a-52,y+40,13,16)
      +14*spot(nx,y+5,9,29)+(male?20:14)*spot(nx,y+21,10,10)
      +9*spot(a-11,y+25,6,6)-5*spot(a-8,y+28,3.8,2.1)
      +1.4*spot(a-4,y+38,2.3,9)-(male?3.5:1.55)*spot(fold(a,y),y+46,3,16)
      +5*spot(x,y+53,29,14)-2.4*spot(x,y+70,17,5)
      +10*chin(x,y)-2.1*spot(a-5-.1*(y-25),y-29,2.4,11)
      -(male?.95:.42)*g(y-52,14)*g(sin(.39*y+.002*x*x+.14*sin(x*.31)),.35);
  }
  function depth(x,y){
    const [w,r,d]=profile(y);
    return d+r*sqrt(max(0,1-(x/w)**2))+features(x,y);
  }
  // Patch functions operate in millimetres. UV frequency follows the body.
  const patch=(part,n,m,sample,closed=false)=>{
    part.grid(head,n,m,(u,v)=>{
      const [x,y,z,tint,k=1]=sample(u,v);
      return [x/1000,y/1000,z/1000,tint,k,u,v];
    },closed);
  };
  patch(skin,116,94,(u,v)=>{
    const y=-116+236*v,angle=(u-.5)*tau,[w,r,d]=profile(y);
    const x=w*sin(angle),a=abs(x),f=step(cos(angle),.05,.46);
    const dx=a-span,dy=y-cy(Math.sign(x));
    const socket=spot(dx,dy-1,21,14);
    const crease=spot(dx,dy+17-.015*dx*dx,19,2.8);
    const lines=g(fold(a,y),2.6)*g(y+46,18);
    const stubble=male?.64*(1-step(y,-57,-30))+.25*g(y+45,7)*g(x,22):0;
    const brow=g(frown(a,y),male?4.8:3.1)*g(dx,20);
    const scar=male?.55*g(x+45-.32*(y-21),1.6)*g(y-24,24):0;
    const wrinkles=g(sin(.53*y+.003*x*x+.2*sin(x*.32)),.47)*g(y-43,16);
    const darken=.11+.061*cos(y*.36+x*.44)*cos(x*.23-y*.17)+f*
      (.91*socket+.35*crease+.88*brow+.46*lines+stubble+.51*spot(x,y+30,17,5)+scar+
       (male?.27:.08)*wrinkles+.25*spot(a-49,y+36,11,17));
    c.copy(skinTone).lerp(shade,clamp(darken,0,1)).lerp(lip,
      f*(.19*g(y+15,13)*g(a-43,14)+.26*spot(x,y+20,12,10)));
    return [x,y,d+r*cos(angle)+f*features(x,y),c];
  },true);
  for(const s of [-1,1]){
    patch(skin,26,10,(u,v)=>{
      const angle=-u*tau*s,up=sin(angle)*v,out=cos(angle)*v;
      const x=s*(76+12*out+3*up);
      const z=4-9*out+5*g(v-.78,.13)-5*g(v,.44);
      return [x,-7+31*up,z,c.copy(skinTone).lerp(shade,.15+.66*g(v,.55))];
    },true);
    patch(skin,14,4,(u,v)=>{
      const x=s*8+(u-.5)*8,y=-28+(v-.5)*3.2*sin(PI*u)+s*(u-.5)*2;
      return [x,y,depth(x,y)+.8,0x231613];
    });
    const center=span*s,h=cy(s);
    // Closed almond-shaped aperture. Lid creases run into the cheek.
    function cornea(t,e){
      const size=(male?4.2:4.83)*(s<0?.88:1);
      const x=center+13.3*t,y=h+e*size*max(0,1-t*t)**.67+.5*s*t;
      return [x,y,depth(center,h)+8.7-3.1*t*t-6.3*t*s-1.6*e*e*(1-t*t)];
    }
    const iris=new Color(male?0x627675:0x574033),dark=new Color(0x0d0a09);
    patch(eye,40,16,(u,v)=>{
      const [x,y,z]=cornea(u*2-1,v*2-1);
      const dx=x-center+.7*s,dy=y-h-.47,r=Math.hypot(dx,dy);
      c.set(0x9c8981);
      if(r<6.2)c.copy(iris).multiplyScalar(1+.21*sin(31*Math.atan2(dy,dx)))
        .lerp(dark,max(1-step(r,2.49,3.18),step(r,4.91,5.97)));
      return [x,y,z+.48*g(r,5),c,.38+.62*sin(v*PI)];
    });
    for(const dir of [-1,1]){
      patch(skin,32,7,(u,v)=>{
        const t=2*u-1,w=dir===1?v:1-v;
        const [px,py,pz]=cornea(t,dir);
        const x=px+7*w*t,y=py+dir*w*(3.4+5.8*sin(u*PI));
        const z=lerp(pz+.4,depth(x,y)-1.1,w)+1.4*sin(w*tau);
        return [x,y,z,c.copy(shade).lerp(skinTone,.12+.32*w+.12*sin(PI*w))];
      });
      patch(eye,26,2,(u,v)=>{
        const [x,y,z]=cornea(2*u-1,dir);
        return [x,y+(v-.5)*(dir>0?1.12:.72),z+.9,dir>0?0x211819:0x6a3631];
      });
    }
    patch(gloss,8,2,(u,v)=>{
      const [x,y,z]=cornea(-.195,.35);
      return [x+.66*v*sin(u*tau),y+.56*v*cos(u*tau),z+.94,0xdee7df];
    });
    for(let i=0;i<27;i++)patch(skin,2,4,(u,v)=>{
      const x=s*(12+i*1.41+v*6)+(u-.5)*(male?1.29:.84)*(1-.9*v);
      const y=-frown(abs(x),0)+v*4.5+2.1*sin(i*8);
      return [x,y,depth(x,y)+.94,hair];
    });
  }
  const edge=t=>-54-2.8*t*t+.53*cos(t*7)+(male?1.9*t:0);
  for(const dir of [-1,1])patch(skin,42,8,(u,v)=>{
    const t=u*2-1,w=dir===1?v:1-v,x=t*24;
    const y=edge(t)+w*dir*(dir===1?4.9-1.8*g(t,.14):7.7)*(1-t*t);
    const z=depth(x,y)+(1-t*t)*(1.1+1.86*sin(w*PI))-1.4*w;
    return [x,y,z,c.copy(lip).lerp(skinTone,w*.74),.68+.26*w];
  });
  patch(eye,36,3,(u,v)=>{
    const t=u*2-1,x=t*24,y=edge(t)+(v-.5)*(male?1.4:3.4)*sin(PI*u);
    return [x,y,depth(x,y)+2*(1-t*t)+.19,0x291913];
  });
  if(male){
    // Greying shadow of stubble and a short uneven moustache.
    for(let i=0;i<840;i++){
      const x=sin(i*49.7)*48,y=-41-64*(.5+.5*sin(i*35.61));
      if(abs(x)>profile(y)[0]*.91 || abs(x)<25&&y>-65 && y<-50)continue;
      patch(skin,1,1,(u,v)=>{
        const px=x-.59*Math.sign(x)*v+(u-.5)*.37,py=y+v*1.16;
        return [px,py,depth(px,py)+.36,0x4c3b33];
      });
    }
    if(visitor){
      // Short greying hair cut high above the temples.
      patch(cloth,92,32,(u,v)=>{
        const a=tau*(u-.5),p=(1-v)*(1.81-.93*g(a,1.3)+.04*cos(a*7));
        return [81*sin(a)*sin(p),125*cos(p),-11+104*cos(a)*sin(p),
          0x746e64,.67+.24*cos(a*63+p*2)+.18*cos(a*31-p*5)];
      },true);
      return;
    }
    // Rolled watch cap, alternating knit ribs and a seam at the back.
    cloth.loft(head,84,[[.032,.084,.107,-.009],[.034,.09,.113,-.009],[.042,.09,.115,-.009],
      [.069,.091,.114,-.01],[.074,.089,.111,-.01],[.075,.085,.109,-.01],
      [.09,.081,.099,-.012],[.107,.071,.089,-.018],[.125,.054,.072,-.021],
      [.136,.024,.044,-.028],[.14,.001,.001,-.034]],0x313431,(x,y,z,a,i)=>{
        const weave=cos(36*a), k=1+.009*weave+.007*sin(a*8+y*99);
        return [x*k,y-.013*(1-cos(a))*(1-step(y,.068,.135)),z*k,i<5?0x393834:0x313536,.83+.17*weave];
      });
    cloth.panel(head,[[.042,.04,.097,.027,0,-.021],[.045,.061,.095,.028,0,-.022]],0x574e3e);
  }else{
    for(let i=0;i<60;i++){
      const a=.77+i/59*(tau-1.54),d=sin(i*13.7);
      patch(cloth,4,12,(u,v)=>{
        const t=1-v,p=Math.min(1,t*1.93)*1.57;
        const angle=a+(u-.5)*.19*(1-t**8*.95)+.11*sin(t*5+i)*t;
        return [(98+6*d)*sin(p)*sin(angle)+11*cos(p),135*cos(p)-276*max(0,t-.51)-12*t*d,
          -10+124*sin(p)*cos(angle)-11*t,hair,.71+.22*d+.12*cos(u*21)];
      });
    }
    patch(cloth,46,9,(u,v)=>{
      const a=(u-.5)*tau,p=(1-v)*(2.06-.94*g(a+.21,1.22));
      return [91*sin(a)*sin(p),132*cos(p),-11+116*cos(a)*sin(p),hair,.73+.22*sin(a*13+p)];
    },true);
    for(let i=0;i<35;i++)patch(cloth,3,10,(u,v)=>{
      const t=1-v,p=.31+t*(.89+.31*sin(i*7)),side=i%3?-1:1;
      const a=.18+t*(side*(.29+.48*sin(i*9))-.15)+(u-.5)*(.21-.2*t);
      return [95*sin(p)*sin(a),135*cos(p),-11+121*sin(p)*cos(a),hair,.8+.3*cos(i+u*5)];
    });
  }
}

