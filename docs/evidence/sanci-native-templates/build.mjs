/* Local fixture only, no networking and no publishing. */
import {instantiateEditorTemplate} from '../../../public/editor-v2/core/editor-templates.js';
import {SANCI_TEMPLATE_CATALOG,SANCI_TEMPLATE_SITE} from '../../../public/editor-v2/core/sanci-native-templates.js';
import {pathToFileURL} from 'node:url';

export const templateKeys=Object.freeze(SANCI_TEMPLATE_CATALOG.map(item=>item.key));
const slugPattern=/^sanci-sablon-(?:[a-z0-9]+)(?:-[a-z0-9]+)*$/;
export function buildDraft(key,{slug='sanci-sablon-'+key}={}){
 const template=SANCI_TEMPLATE_CATALOG.find(item=>item.key===key);
 if(!template)throw new Error('Ismeretlen SANCI-sablon.');
 if(typeof slug!=='string'||slug.length>80||!slugPattern.test(slug))throw new Error('Csak sanci-sablon- kezdetű új próba-slug használható.');
 const title=template.label;
 const document=instantiateEditorTemplate(template.id,{title,slug,siteId:SANCI_TEMPLATE_SITE});
 const id=document.activePageId,description=document.pages[id].metadata.description;
 return {id,title,slug,description,document,isPublished:false};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
 process.stdout.write(JSON.stringify(buildDraft(process.argv[2]??'home',process.argv[3]?{slug:process.argv[3]}:undefined),null,2)+'\n');
