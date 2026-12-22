// Coordinates in metres. Interaction points and cameras use world heights,
// actor poses use the floor beneath the feet.
export const doors={
  flat:[0,13.2,7],bath:[2.6,13.25,5.45],neighbour:[0,10.2,7],
  dwelling:[0,7.2,7],store:[-1.75,7.2,8],exit:[0,1.2,0]
};
export const points={
  ...doors,peephole:[0,13.56,6.94],kettle:[-3.49,13.03,2.38],
  dishes:[-3.49,12.94,1.29],window:[-2,13.55,0],light:[-.85,13.48,6.91],
  phone:[-.82,12.92,4.39],tv:[.23,12.85,1.303],note:[-3.30,13.18,3.55],
  closet:[-2.51,13.25,6.21],closet3:[-2.51,7.25,6.21],
  storeHide:[-5.1,7.25,8],bed:[2.94,12.24,2],
  coat:[1.84,13.4,6.65],keys:[-.79,12.95,4.35],bag:[-1.12,12.91,.54],
  meal:[-1.21,12.82,.97],remote:[3.15,12.62,1.3],tape:[2.4,13.18,3.54],
  chair:[2.34,12.59,2.95],garbage:[-3.32,12.34,1.32],panel:[1.69,4.38,8],
  bin:[9,1,-9],silhouette:[9,1,-9],car:[-10.25,1.15,-4.28],
  help:[-6,1.55,-.03],latch:[.85,1.26,.39],archive:[-3.6,7.36,9.3]
};
const pose=(x,y,z,yaw=0,pitch=0)=>({x,y,z,yaw,pitch});
export const spawn=pose(0,0,-2.35,Math.PI,-.13);
export const peephole=pose(0,13.56,7.09,Math.PI,-.11);
function hide(x,y,z,yaw,leave){
  return {...pose(x,y,z,yaw),leave};
}
export const hides={
  closet:hide(-2.51,13.28,6.35,0,pose(-2.51,12,5.72)),
  closet3:hide(-2.51,7.28,6.35,0,pose(-2.51,6,5.72)),
  storeHide:hide(-5.3,7.28,8,-Math.PI/2,pose(-4.55,6,8,-Math.PI/2)),
  bed:hide(3.1,12.24,2,Math.PI/2,pose(2.52,12,2,Math.PI/2))
};
