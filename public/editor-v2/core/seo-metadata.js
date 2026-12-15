export const SEO_METADATA_LIMITS=Object.freeze({title:120,description:300});

export function normalizeOpenGraphMetadata(value={}){
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Érvénytelen közösségi metaadat.');
 const result={};
 for(const key of ['title','description']){
  const raw=value[key];
  if(raw===undefined||raw===null||raw==='')continue;
  if(typeof raw!=='string')throw new Error('A közösségi metaadat csak szöveg lehet.');
  const normalized=raw.trim();
  if(normalized.length>SEO_METADATA_LIMITS[key]||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(normalized))throw new Error(key==='title'?'A megosztási cím legfeljebb 120 karakter lehet.':'A megosztási leírás legfeljebb 300 karakter lehet.');
  if(normalized)result[key]=normalized;
 }
 return result;
}
