import test from "node:test";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../public/admin-youtube-studio.js",import.meta.url),"utf8");
const start=source.indexOf("  function buildBulkVideoPatch("),end=source.indexOf("  function bulkVideoPanel(",start);
if(start<0||end<0)throw Error("bulk helper not found");
const buildBulkVideoPatch=new Function(source.slice(start,end)+";return buildBulkVideoPatch")();
const base={snippet:{title:"Title",description:"Description",tags:["a","b"]}};
const assert=x=>{if(!x)throw Error("assertion failed")};
const empty={prefix:"",suffix:"",append:"",tags:[]};
const invalid=changes=>{let e;try{buildBulkVideoPatch(base,{...empty,...changes})}catch(x){e=x.message}assert(e==="YOUTUBE_STUDIO_BULK_LIMIT")};
const cases=[
["preserves original and appends selected fields",()=>{const p=buildBulkVideoPatch(base,{prefix:"[NEW] ",suffix:"!",append:"Link",tags:["b","c"]});assert(p.title==="[NEW] Title!"&&p.description==="Description\n\nLink"&&JSON.stringify(p.tags)==='["a","b","c"]'&&base.snippet.title==="Title")}],
["only specified fields written",()=>{const p=buildBulkVideoPatch(base,{...empty,suffix:"!"});assert(Object.keys(p).length===1&&p.title==="Title!")}],
["duplicate tags produce no patch",()=>{assert(Object.keys(buildBulkVideoPatch(base,{...empty,tags:["a","b"]})).length===0)}],
["overlong title denied",()=>invalid({prefix:"x".repeat(100)})],
["overlong multibyte description denied",()=>invalid({append:"á".repeat(2500)})],
["overlong tag list denied",()=>invalid({tags:["x".repeat(501)]})],
["angle brackets denied",()=>invalid({suffix:"<x>"})]
];
for(const [name,run] of cases)test(name,run);
