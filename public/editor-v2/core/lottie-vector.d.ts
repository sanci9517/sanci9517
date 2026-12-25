export const LOTTIE_VECTOR_LIMITS:Readonly<{bytes:number;width:number;height:number;maxSeconds:number;layers:number;shapes:number;vertices:number;keyframes:number;depth:number}>;
export function normalizeLottieVector(raw:unknown):Record<string,unknown>;
export function parseLottieVector(bytes:Uint8Array):Record<string,unknown>;
