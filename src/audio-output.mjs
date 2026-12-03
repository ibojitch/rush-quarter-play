// One output for Phase 4. BGM and SE own their faders; only their sum is limited.
export const outputSample=x=>{
  const a=Math.abs(x);
  return a<=.72?x:Math.sign(x)*(.72+.24*(1-Math.exp(-(a-.72)/.24)));
};
export function makeAudioOutput(){
  let graph;
  return ()=>{
    if(graph)return graph;
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return;
    const ctx=new Context(), input=ctx.createGain(), limiter=ctx.createWaveShaper();
    const n=4097,curve=Float32Array.from({length:n},(_,i)=>outputSample(2*i/(n-1)-1));
    limiter.curve=curve;
    input.connect(limiter);limiter.connect(ctx.destination);
    return graph={ctx,input,limiterPeak:curve[n-1],limiter};
  };
}
