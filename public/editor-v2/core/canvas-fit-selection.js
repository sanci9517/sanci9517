/** Return a bounded editor zoom that fits measured selection bounds in the visible canvas. */
export function fitSelectionZoom({currentZoom,selectionWidth,selectionHeight,viewportWidth,viewportHeight,padding=48,minZoom=.35,maxZoom=1.5}={}){
  const values=[currentZoom,selectionWidth,selectionHeight,viewportWidth,viewportHeight,padding,minZoom,maxZoom];
  if(values.some(value=>typeof value!=="number"||!Number.isFinite(value))||currentZoom<=0||selectionWidth<=0||selectionHeight<=0||viewportWidth<=0||viewportHeight<=0||padding<0||minZoom<=0||maxZoom<minZoom)return null;
  const availableWidth=viewportWidth-padding*2,availableHeight=viewportHeight-padding*2;
  if(availableWidth<=0||availableHeight<=0)return null;
  const target=currentZoom*Math.min(availableWidth/selectionWidth,availableHeight/selectionHeight);
  return Math.max(minZoom,Math.min(maxZoom,target));
}
