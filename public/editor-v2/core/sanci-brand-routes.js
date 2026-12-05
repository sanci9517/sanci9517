// Canonical routes are a fixed, default-site allowlist. Reserved slugs make one
// published Page Model the explicit opt-in target for each route; the draft
// metadata must also match, so an ordinary page cannot silently take it over.
const rows=Object.freeze([
 ['home','/'],['twitch','/twitch/'],['youtube','/youtube/'],['tiktok','/tiktok/'],['schedule','/adasrend/'],['community','/kozosseg/'],['about','/rolam/'],['shows','/musorok/'],['journal','/naplo/'],['partnership','/egyuttmukodes/'],['contact','/kapcsolat/'],['shop','/shop/'],['shop-kapucnis','/shop/kapucnis/'],['shop-polo','/shop/polo/'],['shop-sapka','/shop/sapka/'],['shop-egerpad','/shop/egerpad/'],['shop-matrica','/shop/matrica/'],['shop-jelveny','/shop/jelveny/'],['shop-bogre','/shop/bogre/'],['shop-aszi-pluss','/shop/aszi-pluss/'],['merch','/merch/'],['game','/jatekter/'],['giveaway','/nyeremenyjatek/'],['loyalty','/huseg/'],['journal-egy-valtoztatas','/naplo/egy-valtoztatas/'],['journal-harom-masodperc','/naplo/harom-masodperc/'],['journal-hearthstone-elso-pakli','/naplo/hearthstone-elso-pakli/'],['journal-indie-elso-este','/naplo/indie-elso-este/'],['journal-duo-jelzes','/naplo/duo-jelzes/']
]);
export const SANCI_SITE_ID='site-default';
export const SANCI_BRAND_ROUTES=Object.freeze(rows.map(([key,path])=>Object.freeze({key,path,slug:'sanci-route-'+key})));
export const SANCI_SITE_SHELL_SLUG='sanci-site-shell';
export function sanciRouteForPath(path){return SANCI_BRAND_ROUTES.find(row=>row.path===path)||null}
export function sanciRouteForSlug(slug){return SANCI_BRAND_ROUTES.find(row=>row.slug===slug)||null}
export function sanciRouteForTemplate(templateId){return typeof templateId==='string'&&templateId.startsWith('sanci-native-')?SANCI_BRAND_ROUTES.find(row=>row.key===templateId.slice('sanci-native-'.length))||null:null}
export function sanciPageRoute(page,siteId){
 if(siteId!==SANCI_SITE_ID||!page||typeof page!=='object')return null;
 const route=sanciRouteForSlug(page.slug);
 return route&&page.metadata?.sanciPublicRoute===route.path?route:null;
}
export function isSanciSiteShell(page,siteId){return siteId===SANCI_SITE_ID&&page?.slug===SANCI_SITE_SHELL_SLUG&&page?.metadata?.sanciSiteShell===true}
