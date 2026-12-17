// Real standing positions, in world metres. Do not bypass the spatial checks.
export function locationFor(id,world){
  const hall={x:37,z:17.25,y:0,yaw:Math.PI/2};
  const desk={x:41.57,z:9,y:3.6,yaw:0};
  const window={x:5.5,z:4,y:0,yaw:0};
  const locations={
    doorway:{x:47.5,y:0,z:20,yaw:0},
    underDesk:desk,release:{...desk,z:8},
    blindSide:{...hall,x:48.2},
    wrongNumber:{x:10.416,z:14.159,y:0,yaw:Math.PI*5/8},
    landing:{...hall,x:25.5,z:31.1},
    glass:window,crossing:window,passenger:world.liftTo({},3),
    drawer:{x:24.53,z:6.65,y:0,yaw:0},
    ceiling:{...hall,y:7.2},longHall:{...hall,y:3.6},lowEyes:{...hall,y:7.2},
    overtake:{...hall,y:3.6},brokenNeck:{...hall,y:7.2},
  };
  const triggers={
    behind:{moving:true},deadAir:{calm:14},lightOut:{extinguished:true},
    overtake:{moving:true,sprint:1.9},lowEyes:{crouch:true},passenger:{lift:true},
    release:{unhidden:true},blindSide:{turned:true},brokenNeck:{idle:4},
    beam:{beam:8},drawer:{storage:true},
  };
  return {player:locations[id]??hall,signals:{phase:3,pitch:0,...triggers[id]}};
}
