/* Bounded data-only gradient grammar. Not a general CSS parser: no URLs,
 * functions in stops, escapes, variables or executable/custom CSS. */
export const MAX_GRADIENT_STOPS = 4;
const colorPattern = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i;
const decimal = /^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/;
function boundedNumber(raw, max) {
  if(typeof raw!=='number' && (typeof raw!=='string'||!decimal.test(raw)))return null;
  const n=Number(raw);
  return Number.isFinite(n)&&n>=0&&n<=max&&Math.abs(n*1000-Math.round(n*1000))<1e-6?n:null;
}
export function parseInspectorGradient(raw) {
  if(typeof raw!=='string'||raw.length>384)return null;
  const match=/^linear-gradient\(([\d.]+)deg, (.+)\)$/.exec(raw);
  if(!match)return null;
  const angle=boundedNumber(match[1],360);
  if(angle===null)return null;
  const stops=match[2].split(', ');
  if(stops.length<2||stops.length>MAX_GRADIENT_STOPS)return null;
  let previous=-1;
  const result=[];
  for(const stop of stops){
    const value=/^(#[\da-f]+) ([\d.]+)%$/i.exec(stop);
    if(!value||!colorPattern.test(value[1]))return null;
    const position=boundedNumber(value[2],100);
    if(position===null||position<previous)return null;
    result.push({color:value[1],position});previous=position;
  }
  return {angle,stops:result};
}
export function formatInspectorGradient(model) {
  const angle=boundedNumber(model?.angle,360);
  const stops=model?.stops;
  if(angle===null||!Array.isArray(stops)||stops.length<2||stops.length>MAX_GRADIENT_STOPS)throw new Error('A színátmenethez 0–360° és 2–4 színpont szükséges.');
  let previous=-1;
  const formatted=stops.map(stop=>{
    const position=boundedNumber(stop?.position,100);
    if(typeof stop?.color!=='string'||!colorPattern.test(stop.color)||position===null||position<previous)throw new Error('Adj meg HEX színeket és növekvő, 0–100% közötti színpontokat.');
    previous=position;return `${stop.color} ${position}%`;
  });
  return `linear-gradient(${angle}deg, ${formatted.join(', ')})`;
}
