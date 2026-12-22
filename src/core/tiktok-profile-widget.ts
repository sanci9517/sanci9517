/** Public, isolated official TikTok creator-profile embed. It never uses OAuth,
 * reads account/session data, persists video metadata or accepts authored HTML. */
const PROFILE_HANDLE=/^[A-Za-z0-9._]{1,24}$/;
const HEADERS={
  "Content-Type":"text/html; charset=utf-8",
  "Cache-Control":"no-store",
  "Referrer-Policy":"no-referrer",
  "X-Content-Type-Options":"nosniff",
  "X-Robots-Tag":"noindex, nofollow",
  "Content-Security-Policy":"sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src https://www.tiktok.com/embed.js; style-src 'unsafe-inline'; frame-src https://www.tiktok.com; img-src https://www.tiktok.com data:; connect-src https://www.tiktok.com; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  "Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=(), usb=()"
};
export function tiktokProfileWidget(request:Request):Response{
  if(request.method!=="GET"&&request.method!=="HEAD")return new Response(null,{status:405,headers:{Allow:"GET, HEAD","Cache-Control":"no-store"}});
  const params=new URL(request.url).searchParams;
  const handles=params.getAll("handle"),handle=handles[0]??"";
  if(handles.length!==1||[...params.keys()].some(key=>key!=="handle")||!PROFILE_HANDLE.test(handle)||handle.endsWith(".")){
    return new Response(request.method==="HEAD"?null:"Érvénytelen profil.",{status:400,headers:HEADERS});
  }
  const profile="https://www.tiktok.com/@"+handle;
  // Strictly validated identifier is ASCII alphanumeric/period/underscore.
  const body=`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TikTok profil</title><style>body{margin:0;color:#e8e8ed;background:#111216;font:15px/1.5 system-ui,sans-serif;overflow-x:hidden}main{padding:9px;min-width:0}blockquote{margin:0 auto;width:100%;max-width:780px}a{color:inherit;text-underline-offset:3px}p{text-align:center;margin:8px 0}iframe{max-width:100%}.tiktok-embed>section{min-height:380px;box-sizing:border-box;display:grid;align-content:center;justify-items:center;gap:14px;padding:24px;text-align:center;border:1px solid #3c353d;border-radius:16px;background:radial-gradient(ellipse at 50% 30%,#27212b,#111216 75%)}.tiktok-embed>section p{max-width:340px;color:#c5c3cc}.tiktok-embed>section a{padding:10px 18px;background:#28212a;border:1px solid #e8e8ed;border-radius:999px;font-weight:650}</style></head><body><main><p><a href="${profile}" target="_blank" rel="noopener noreferrer">@${handle} megnyitása a TikTokon ↗</a></p><blockquote class="tiktok-embed" cite="${profile}" data-unique-id="${handle}" data-embed-type="creator" style="max-width:780px;min-width:288px;"><section><p>Ha a videók nem töltődnek be, itt közvetlenül megnyithatod a TikTok-profilt.</p><a target="_blank" rel="noopener noreferrer" href="${profile}">@${handle} ↗</a></section></blockquote><script async src="https://www.tiktok.com/embed.js" referrerpolicy="no-referrer"></script></main></body></html>`;
  return new Response(request.method==="HEAD"?null:body,{status:200,headers:HEADERS});
}
