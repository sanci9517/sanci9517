// A single module identity across versioned Editor state/command imports.
// Local capability only; the server's independent compile-time gate and
// authenticated scope/revision fences control persistence and publication.
const admittedStates=new WeakSet();
export const hasAuthoredState=state=>admittedStates.has(state);
export function bindAuthoredState(state){admittedStates.add(state);return state;}
