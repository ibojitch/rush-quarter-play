// The mobile target is 200% of the previous CSS diameters. Fit four separate
// circular touch targets without covering the HUD or OS gesture gutters.
const target=2, clearance=7, grid=10;
const center=(x,y,r)=>({x,y,r});
const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r+clearance;
function free(circle,obstacles){
  return obstacles.every(b=>Math.hypot(Math.max(b.left-circle.x,0,circle.x-b.right),
    Math.max(b.top-circle.y,0,circle.y-b.bottom))>=circle.r+clearance);
}
function samples(lo,hi){
  const result=[];
  for(let a=hi;a>=lo;a-=grid)result.push(a);
  if(hi>=lo&&result.at(-1)!==lo)result.push(lo);
  return result;
}
export function fitTouchControls({width,height,left,right,bottom,stick,action,obstacles}){
  for(let i=0;i<40;i++){
    const scale=target-i*.025;
    const sr=Math.floor(stick*scale/2), ar=Math.floor(action*scale/2);
    if(height-bottom-2*sr<0)continue;
    const stickLeft=left+sr, stickRight=Math.min(width-right-sr,
      stickLeft+(width>height?width*.22:0));
    const pad=samples(stickLeft,stickRight).reverse()
      .map(x=>center(x,height-bottom-sr,sr)).find(p=>free(p,obstacles));
    if(!pad)continue;
    const candidates=[];
    const xs=samples(left+ar,width-right-ar),ys=samples(ar,height-bottom-ar);
    for(const y of ys)for(const x of xs){
      const p=center(x,y,ar);
      if(apart(p,pad)&&free(p,obstacles))candidates.push(p);
    }
    // Prefer low targets on the right, then higher or farther inward as needed.
    const rightEdge=width-right-ar;
    const preference=p=>(height-p.y)+.8*(rightEdge-p.x);
    candidates.sort((a,b)=>preference(a)-preference(b));
    for(const attack of candidates.slice(0,42)){
      const other=candidates.filter(p=>apart(attack,p));
      for(let n=0;n<other.length;n++){
        const dash=other.find((p,j)=>j>n&&apart(other[n],p));
        if(dash)return {scale,stick:pad,attack,guard:other[n],dash};
      }
    }
  }
  return null; // Keep the original controls on exceptionally small windows.
}
export function attachTouchZoom(game){
  const hud=game.querySelector('.top-hud'), deck=game.querySelector('.input-deck'), actions=game.querySelector('.actions');
  const els=Object.fromEntries(['stick','attack','guard','dash'].map(id=>[id,game.querySelector('#'+id)]));
  const media=matchMedia('(pointer: coarse), (max-width: 520px)');
  let latest='';
  function refresh(){
    if(game.dataset.title!=='false'||!media.matches){
      delete game.dataset.touchZoom;latest='';return;
    }
    const bounds=game.getBoundingClientRect();
    const rects=[...hud.querySelectorAll('.brand,.vital,.stage-route,#wart-status,#boss-vitals,nav')]
      .map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
    const signature=[bounds.width,bounds.height,...rects.flatMap(r=>[r.left,r.top,r.width,r.height])].join('/');
    if(signature===latest)return;
    latest=signature;
    delete game.dataset.touchZoom;
    const ds=getComputedStyle(deck), as=getComputedStyle(actions);
    const plan=fitTouchControls({width:bounds.width,height:bounds.height,
      left:parseFloat(ds.left),right:parseFloat(as.right),bottom:parseFloat(as.bottom),
      stick:els.stick.offsetWidth,action:els.attack.offsetWidth,
      obstacles:rects.map(r=>({left:r.left-bounds.left,right:r.right-bounds.left,top:r.top-bounds.top,bottom:r.bottom-bounds.top}))});
    if(!plan)return;
    for(const [id,e] of Object.entries(els)){
      const {x,y,r}=plan[id];
      e.style.setProperty('--touch-x',x-r+'px');
      e.style.setProperty('--touch-y',y-r+'px');
      e.style.setProperty('--touch-d',2*r+'px');
    }
    game.dataset.touchZoom=String(plan.scale);
  }
  const observer=new ResizeObserver(refresh);
  observer.observe(game);observer.observe(hud);
  media.addEventListener('change',refresh);
  return refresh;
}
