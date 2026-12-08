// Canvas drag and keyboard resizing share the same border-box bounds and
// proportional solver. Author CSS constraints take precedence over the editor's
// convenience floor: even an intentional max-width smaller than 24px survives.
export const CANVAS_RESIZE_MIN_SIZE=24;

const positive=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const rounded=value=>Math.round(value*1000)/1000;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
function axisBounds(min,max,floor){
  const authoredMin=positive(min)?min:0;
  // CSS min-size wins when the author specifies a smaller max-size.
  const high=positive(max)?Math.max(authoredMin,max):Infinity;
  return {min:Math.min(high,Math.max(authoredMin,floor)),max:high};
}
export function canvasResizeBounds({minWidth,maxWidth,minHeight,maxHeight}={},minSize=CANVAS_RESIZE_MIN_SIZE){
  const floor=positive(minSize)?minSize:CANVAS_RESIZE_MIN_SIZE;
  return {width:axisBounds(minWidth,maxWidth,floor),height:axisBounds(minHeight,maxHeight,floor)};
}

/** Pick the dominant relative change; ties favor width for stable corner drags. */
export function canvasResizeAxis({startWidth,startHeight,width,height}){
  const x=Math.abs(width-startWidth)/Math.max(1,startWidth),y=Math.abs(height-startHeight)/Math.max(1,startHeight);
  return x>=y?'width':'height';
}

/**
 * Constrain the desired border-box size in CSS pixels. A proportional resize
 * uses a single controlling axis, intersecting both dimensions' constraints
 * before rounding. If no ratio-preserving size satisfies the authored bounds,
 * return the independently constrained size instead of violating CSS limits.
 */
export function constrainCanvasResize({width,height,constraints,minSize=CANVAS_RESIZE_MIN_SIZE,ratio=null,axis='width',integer=true}={}){
  const bounds=canvasResizeBounds(constraints,minSize);
  const w=positive(width)?width:bounds.width.min,h=positive(height)?height:bounds.height.min;
  const normalize=value=>integer?Math.round(value):rounded(value);
  if(Number.isFinite(ratio)&&ratio>0){
    const low=Math.max(bounds.width.min,bounds.height.min*ratio);
    const high=Math.min(bounds.width.max,bounds.height.max*ratio);
    if(low<=high){
      const wanted=axis==='height'?h*ratio:w;
      const proportionalWidth=clamp(wanted,low,high);
      return {width:clamp(rounded(proportionalWidth),bounds.width.min,bounds.width.max),height:clamp(rounded(proportionalWidth/ratio),bounds.height.min,bounds.height.max),ratioPreserved:true};
    }
  }
  return {width:clamp(normalize(w),bounds.width.min,bounds.width.max),height:clamp(normalize(h),bounds.height.min,bounds.height.max),ratioPreserved:false};
}

const cssPx=value=>typeof value==='string'&&/^\d+(?:\.\d+)?px$/.test(value.trim())?Number.parseFloat(value):null;
const cssNumber=value=>Number.parseFloat(value)||0;
function contentExtent(parent,axis){
  if(!parent?.ownerDocument?.defaultView)return null;
  const style=parent.ownerDocument.defaultView.getComputedStyle(parent);
  // A grid item's percentage may resolve against its own grid area rather
  // than the whole grid. Leave that to the browser's measured used size.
  if(style.display.includes('grid'))return null;
  const width=axis==='width';
  const size=width?parent.clientWidth:parent.clientHeight;
  return Math.max(0,size-cssNumber(width?style.paddingLeft:style.paddingTop)-cssNumber(width?style.paddingRight:style.paddingBottom));
}
function cssConstraint(value,parent,axis){
  const pixels=cssPx(value);
  if(pixels!==null)return pixels;
  if(typeof value==='string'&&/^\d+(?:\.\d+)?%$/.test(value.trim())){
    const extent=contentExtent(parent,axis);
    // Percentage heights depend on a definite containing-block height. For
    // both height and grid percentages, the measured used border box is the
    // final authority rather than an invented containing-block constraint.
    if(axis==='width'&&extent!==null)return extent*Number.parseFloat(value)/100;
  }
  return null;
}
export function readCanvasResizeConstraints(element){
  const style=element.ownerDocument.defaultView.getComputedStyle(element),parent=element.parentElement;
  const widthMin=cssConstraint(style.minWidth,parent,'width'),widthMax=cssConstraint(style.maxWidth,parent,'width');
  const heightMin=cssConstraint(style.minHeight,parent,'height'),heightMax=cssConstraint(style.maxHeight,parent,'height');
  const extras=canvasResizeBoxExtras(style);
  return {minWidth:widthMin===null?null:widthMin+extras.width,maxWidth:widthMax===null?null:widthMax+extras.width,
    minHeight:heightMin===null?null:heightMin+extras.height,maxHeight:heightMax===null?null:heightMax+extras.height};
}
function canvasResizeBoxExtras(style){
  if(style.boxSizing==='border-box')return {width:0,height:0};
  return {width:cssNumber(style.paddingLeft)+cssNumber(style.paddingRight)+cssNumber(style.borderLeftWidth)+cssNumber(style.borderRightWidth),
    height:cssNumber(style.paddingTop)+cssNumber(style.paddingBottom)+cssNumber(style.borderTopWidth)+cssNumber(style.borderBottomWidth)};
}
/** Layout dimensions unaffected by canvas zoom or author transforms. */
export function readCanvasResizeSize(element){
  const style=element.ownerDocument.defaultView.getComputedStyle(element),extras=canvasResizeBoxExtras(style);
  return {width:(cssPx(style.width)??Math.max(0,element.offsetWidth-extras.width))+extras.width,
    height:(cssPx(style.height)??Math.max(0,element.offsetHeight-extras.height))+extras.height};
}
/** Map the physical handle axes to the active authored CSS size declarations.
 * A logical overriding declaration resolves through computed (including inherited)
 * writing-mode. Untouched physical-only nodes retain their original contract.
 */
export function canvasResizePropertyKeys(element){
  const writingMode=element.ownerDocument.defaultView.getComputedStyle(element).writingMode;
  const vertical=/^(?:vertical|sideways)-/.test(writingMode||'');
  const widthKey=vertical?'blockSize':'inlineSize',heightKey=vertical?'inlineSize':'blockSize';
  return {width:element.style[widthKey]?widthKey:'width',height:element.style[heightKey]?heightKey:'height'};
}
export function captureCanvasResizeStyles(element){
  const keys=canvasResizePropertyKeys(element);
  return Object.fromEntries(Object.values(keys).map(key=>[key,element.style[key]||'']));
}
export function restoreCanvasResizeStyles(element,snapshot){
  for(const [key,value] of Object.entries(snapshot||{}))element.style[key]=value;
}
/** Apply a border-box preview and report the browser's actual used size. */
export function applyCanvasResizePreview(element,{width,height}){
  const extras=canvasResizeBoxExtras(element.ownerDocument.defaultView.getComputedStyle(element));
  const keys=canvasResizePropertyKeys(element);
  element.style[keys.width]=`${rounded(Math.max(0,width-extras.width))}px`;
  element.style[keys.height]=`${rounded(Math.max(0,height-extras.height))}px`;
  const actual=readCanvasResizeSize(element);
  return {width:rounded(actual.width),height:rounded(actual.height)};
}
/** Persist the CSS width/height that yield the measured border box. */
export function canvasResizePatch(element,{width,height}){
  const extras=canvasResizeBoxExtras(element.ownerDocument.defaultView.getComputedStyle(element));
  const keys=canvasResizePropertyKeys(element);
  return {[keys.width]:`${rounded(Math.max(0,width-extras.width))}px`,[keys.height]:`${rounded(Math.max(0,height-extras.height))}px`};
}
