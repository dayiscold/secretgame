export const defaultQuality='integrated';

export const graphicsPresets={
  integrated:'Встроенная графика · до 30 кадров/с',
  low:'Низкая',
  medium:'Средняя',
  high:'Высокая · динамические тени',
};

export function graphicsQuality(value){
  return typeof value==='string' && Object.hasOwn(graphicsPresets,value)?value:defaultQuality;
}

export function usesDirectRendering(quality){
  return quality==='integrated' || quality==='low';
}

export function renderPixelRatio(quality,width,height,deviceRatio,scale=1){
  if(quality==='integrated')return Math.min(deviceRatio,.70,1152/width,648/height)*scale;
  return Math.min(deviceRatio,quality==='high'?1.65:quality==='low'?.75:1);
}
