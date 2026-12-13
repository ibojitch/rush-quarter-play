// Six toggles restore the original sound state. Nothing is persisted across a reload.
export const titleToggleCount=6;
export const titleToggleWindowMs=4000;
export function createStageSelectGesture(){
  let times=[],unlocked=false;
  return {record(now){
    if(unlocked||!Number.isFinite(now))return false;
    if(times.length&&now<times.at(-1))times=[];
    times=times.filter(t=>now-t<=titleToggleWindowMs);
    times.push(now);
    if(times.length<titleToggleCount)return false;
    unlocked=true;times=[];return true;
  }};
}
