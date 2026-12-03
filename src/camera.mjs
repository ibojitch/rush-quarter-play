import * as THREE from 'three';
import {movementBasis,smooth} from './simulation.mjs';
export function createFollowCamera(cfg){
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,cfg.near,cfg.far);
  const basis=movementBasis(cfg.yawDegrees), elev=cfg.elevationDegrees*Math.PI/180;
  const orbit=cfg.distance*Math.cos(elev), rising=cfg.distance*Math.sin(elev);
  const target={x:0,z:0};
  function update(player,dt,snap=false){
    const v=snap?1:smooth(cfg.followRate,dt);
    target.x+=(player.x+basis.forward.x*cfg.lead-target.x)*v;
    target.z+=(player.z+basis.forward.z*cfg.lead-target.z)*v;
    camera.position.set(target.x-basis.forward.x*orbit,cfg.targetY+rising,target.z-basis.forward.z*orbit);
    camera.lookAt(target.x,cfg.targetY,target.z);
  }
  function resize(w,h){
    const aspect=w/h, half=Math.max(cfg.viewHeight,cfg.minWidth/aspect)/2;
    camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
  }
  return {camera,resize,update,target,basis};
}
