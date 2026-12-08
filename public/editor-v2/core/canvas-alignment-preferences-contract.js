/** Shared account wire contract. No document, page, or tenant-specific IDs. */
export function isValidCanvasAlignmentAccountPreferences(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const keys=['version','gridVisible','snapEnabled','guidesVisible','gridSpacing'];
  return Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key))&&
    value.version===1&&['gridVisible','snapEnabled','guidesVisible'].every(key=>typeof value[key]==='boolean')&&
    Number.isInteger(value.gridSpacing)&&value.gridSpacing>=4&&value.gridSpacing<=64;
}
