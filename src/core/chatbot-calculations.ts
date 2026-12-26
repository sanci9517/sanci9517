import {CHATBOT_SCALAR_TRANSFORMS,isChatbotScalarTransform,renderChatbotScalarTransform} from "./chatbot-scalar-transforms";
/** Bounded declarative command computations. All inputs are literal parsed
 * command arguments, not executable expressions or an external data source. */
export const CHATBOT_CALCULATION_VARIABLES = ["random.number", "math.add", "math.sub", "math.mul", "math.div", "text.repeat", ...CHATBOT_SCALAR_TRANSFORMS] as const;
export type ChatbotCalculationVariable = typeof CHATBOT_CALCULATION_VARIABLES[number];
const names = new Set<string>(CHATBOT_CALCULATION_VARIABLES);
export const isChatbotCalculationVariable = (name:string):name is ChatbotCalculationVariable => names.has(name);
const MAX = 1_000_000_000;
const MAX_RANDOM_WIDTH = 1_000_000;
function integer(value:string):number|null {
  // No signs on zero, alternate bases, leading zeros, floats, exponent notation, or Unicode digit coercion.
  if(!/^(?:0|-?[1-9][0-9]{0,9})$/u.test(value))return null;
  const n=Number(value);
  return Number.isSafeInteger(n)&&Math.abs(n)<=MAX?n:null;
}
function pair(args:string):[number,number]|null {
  const items=args.split(/\s+/u);
  if(items.length!==2)return null;
  const a=integer(items[0]),b=integer(items[1]);
  return a===null||b===null?null:[a,b];
}
export function chatbotRandomRange(args:string):{min:number,max:number,size:number}|null {
  const p=pair(args);if(!p)return null;
  const [min,max]=p,size=max-min+1;
  return size>=1&&size<=MAX_RANDOM_WIDTH?{min,max,size}:null;
}
/** Signed integers, capped magnitude; division outputs a locale-independent
 * decimal with at most six fractional digits, rounded half away from zero. */
export function renderChatbotCalculation(name:ChatbotCalculationVariable,args:string):string|null {
  if(isChatbotScalarTransform(name))return renderChatbotScalarTransform(name,args);
  if(name==="random.number")return null; // pre-sampled exactly once by the trusted runtime
  if(name==="text.repeat"){
    const match=/^([1-5])\s+([^\s].*)$/u.exec(args);
    if(!match)return null;
    const value=match[2].normalize("NFC");
    if([...value].length>80||/[\p{Cc}\p{Cf}]/u.test(value)||value.startsWith("/")||!value.trim())return null;
    return value.repeat(Number(match[1]));
  }
  const p=pair(args);if(!p)return null;
  const [a,b]=p;
  if(name==="math.div"){
    if(b===0)return null;
    // BigInt is exact even when the scaled intermediate exceeds safe Number precision.
    const scale=1_000_000n, x=BigInt(Math.abs(a))*scale, den=BigInt(Math.abs(b));
    const rounded=(x+den/2n)/den;
    const sign=rounded!==0n&&((a<0)!==(b<0))?"-":"";
    const whole=rounded/scale, fraction=(rounded%scale).toString().padStart(6,"0").replace(/0+$/u,"");
    return sign+whole.toString()+(fraction?"."+fraction:"");
  }
  const x=BigInt(a),y=BigInt(b);
  const result=name==="math.add"?x+y:name==="math.sub"?x-y:name==="math.mul"?x*y:null;
  return result!==null&&result>=-BigInt(MAX)&&result<=BigInt(MAX)?result.toString():null;
}
