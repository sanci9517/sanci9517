/** Local literal transformations, never a URL fetch or expression interpreter. */
export const CHATBOT_SCALAR_TRANSFORMS = ["math.round", "text.url_encode", "text.url_decode"] as const;
export type ChatbotScalarTransform=typeof CHATBOT_SCALAR_TRANSFORMS[number];
const TRANSFORMS=new Set<string>(CHATBOT_SCALAR_TRANSFORMS);
const MAX=1_000_000_000n;
const SAFE_CONTROL=/[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u;
export function isChatbotScalarTransform(name:string):name is ChatbotScalarTransform {return TRANSFORMS.has(name);}
// Signed decimal in canonical ASCII form, up to 6 meaningful fractional digits.
// Output half away from zero using only exact integer math (no binary float drift).
export function chatbotRoundDecimal(args:string):string|null {
 const match=/^(-?)(0|[1-9][0-9]{0,9})(?:\.([0-9]{1,6}))?\s+([0-6])$/u.exec(args);
 if(!match)return null;
 const [,sign,whole,frac="",precision]=match,scale=1_000_000n;
 const scaled=BigInt(whole)*scale+BigInt(frac.padEnd(6,"0"));
 if(scaled>MAX*scale||sign==="-"&&scaled===0n)return null;
 const divisor=10n**BigInt(6-Number(precision));
 const rounded=((scaled+divisor/2n)/divisor)*divisor;
 if(rounded>MAX*scale)return null;
 const negative=sign==="-"&&rounded!==0n?"-":"";
 const fraction=(rounded%scale).toString().padStart(6,"0").slice(0,Number(precision));
 return negative+(rounded/scale).toString()+(fraction?"."+fraction:"");
}
export function renderChatbotScalarTransform(name:ChatbotScalarTransform,args:string):string|null {
 if(name==="math.round")return chatbotRoundDecimal(args);
 if(name!=="text.url_encode"&&name!=="text.url_decode")return null;
 if(typeof args!=="string"||!args.trim()||[...args].length>150||SAFE_CONTROL.test(args))return null;
 try {
  const out=(name==="text.url_encode"?encodeURIComponent(args):decodeURIComponent(args)).normalize("NFC");
  if(!out.trim()||[...out].length>400||SAFE_CONTROL.test(out))return null;
  return out;
 }catch{return null;}
}
