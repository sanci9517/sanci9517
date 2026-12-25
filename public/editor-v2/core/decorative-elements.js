// Shared between the Editor commands, Inspector and public renderer.
// Legacy divider/spacer nodes are only upgraded on explicit creation/edit.
export const DIVIDER_LINE_STYLES = Object.freeze(['solid','dashed','dotted','double']);
export const DIVIDER_SHAPES=Object.freeze({line:'Vonal',wave:'Hullám',curve:'Ív',slope:'Átló',zigzag:'Cikkcakk',ridge:'Hegygerinc'});
const SHAPE_PATHS=Object.freeze({wave:'M0 50 C250 0 250 100 500 50 S750 0 1000 50 V100 H0 Z',curve:'M0 100 Q500 -100 1000 100 Z',slope:'M0 100 L1000 0 V100 Z',zigzag:'M0 100 L125 0 250 100 375 0 500 100 625 0 750 100 875 0 1000 100 Z',ridge:'M0 100 L250 40 400 65 600 0 750 55 850 30 1000 100 Z'});
const VALID_HEX=/^#[0-9a-f]{6}$/i;

export function defaultDividerStyle() {
 return {version:1,thickness:2,color:'#94a3b8',lineStyle:'solid'};
}

export function normalizeDividerStyle(input) {
 if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Hiányzó elválasztóvonal-beállítás');
 const thickness=Number(input.thickness);
 if(input.version!==1||!Number.isInteger(thickness)||thickness<1||thickness>24)throw new Error('A vonal vastagsága 1 és 24 képpont között lehet');
 const color=String(input.color||'').trim();
 if(!VALID_HEX.test(color))throw new Error('A vonal színe #RRGGBB formátumú legyen');
 if(!DIVIDER_LINE_STYLES.includes(input.lineStyle))throw new Error('Nem támogatott vonalstílus');
 const result={version:1,thickness,color:color.toLowerCase(),lineStyle:input.lineStyle};
 if(input.shape!==undefined){if(typeof input.shape!=='string'||!Object.hasOwn(DIVIDER_SHAPES,input.shape))throw new Error('Nem támogatott elválasztó alakzat');result.shape=input.shape;}
 if(input.shapeHeight!==undefined){if(!Number.isInteger(input.shapeHeight)||input.shapeHeight<8||input.shapeHeight>160)throw new Error('Az alakzat magassága 8 és 160 képpont közötti egész szám legyen');result.shapeHeight=input.shapeHeight;}
 if(input.shapeFlip!==undefined){if(typeof input.shapeFlip!=='boolean')throw new Error('Érvénytelen tükrözés');result.shapeFlip=input.shapeFlip;}
 return result;
}

export function dividerShapeHtml(input){
 let cfg;try{cfg=normalizeDividerStyle(input)}catch{return '';}
 const path=Object.hasOwn(SHAPE_PATHS,cfg.shape)?SHAPE_PATHS[cfg.shape]:'';
 if(!path)return '';
 return `<span class="creator-shape-divider" style="display:block;width:100%;line-height:0"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" width="100%" height="${cfg.shapeHeight??64}" viewBox="0 0 1000 100" preserveAspectRatio="none" style="display:block"><path d="${path}" fill="${cfg.color}"${cfg.shapeFlip?' transform="translate(0 100) scale(1 -1)"':''}/></svg></span>`;
}
