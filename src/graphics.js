export const defaultQuality='integrated';

export const graphicsPresets={
  integrated:'Встроенная графика · до 30 кадров/с',
  low:'Низкая',
  medium:'Средняя',
  high:'Высокая · тени и отражения',
};

export function graphicsQuality(value){
  return typeof value==='string' && Object.hasOwn(graphicsPresets,value)?value:defaultQuality;
}

// Keep explicit choices, including the low-power preset, across upgrades.
export function initialQuality(value,{deviceMemory,hardwareConcurrency}){
  if(value!=null)return graphicsQuality(value);
  return deviceMemory<=4 || hardwareConcurrency<=4 ? 'integrated' : 'high';
}

export function usesDirectRendering(quality){
  return quality==='integrated' || quality==='low';
}

export function renderPixelRatio(quality,width,height,deviceRatio,scale=1){
  if(quality==='integrated')return Math.min(deviceRatio,.70,1152/width,648/height)*scale;
  // Bound memory use for multisampled HDR, depth and the reflection mip chain.
  if(quality==='high')return Math.min(deviceRatio,1.65,Math.sqrt(3840*2160/(width*height)));
  return Math.min(deviceRatio,quality==='low'?.75:1);
}
