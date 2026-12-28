import { add, sub, dot, scale, product, unit } from './geometry.js'
import { clamp, ground } from './terrain.js'

const { sin, cos }=Math
// A keyboard diagonal along the default bearing runs through the stair
// opening and the workshop door without requiring constant correction.
const initial={yaw:.759, pitch:.568, distance:17.65}
export function approach(a,b,speed,dt) {
  return b+(a-b)*Math.exp(-speed*dt)
}
export function turn(a,b,speed,dt) {
  const d=Math.atan2(sin(b-a),cos(b-a))
  return a+d*(1-Math.exp(-dt*speed))
}

export class Camera {
  constructor() {
    this.goal={...initial}
    this.yaw=initial.yaw
    this.pitch=initial.pitch
    this.distance=initial.distance
    this.near=.5
    this.far=96
  }
  home() { Object.assign(this.goal,initial) }
  orbit(dx,dy) {
    this.goal.yaw+=dx
    this.goal.pitch=clamp(this.goal.pitch+dy,.435,1.14)
  }
  zoom(factor) {
    this.goal.distance=clamp(this.goal.distance*factor,9.5,31)
  }
  movement(right,down) {
    const c=cos(this.yaw), s=sin(this.yaw)
    return [c*right-s*down,s*right+c*down]
  }
  update(player,dt,width,height,indoors,tow=false) {
    const reset=!this.look || Math.hypot(this.look[0]-player.x,this.look[2]-player.z)>3
    this.width=width
    this.height=height
    this.yaw=turn(this.yaw,this.goal.yaw,19,dt)
    this.pitch=approach(this.pitch,this.goal.pitch+(indoors?.088:0),7,dt)
    const distance=this.goal.distance*(indoors?.808:tow?1.18:1)
    this.distance=reset ? distance : approach(this.distance,distance,8.5,dt)
    // Include the skiff and its stern line above the on-screen controls.
    const target=tow ? [player.x-1.65,player.y-.17,player.z+1.32] : [player.x,player.y,player.z]
    if (reset) this.look=target
    else for (let i=0;i<3;i++) this.look[i]=approach(this.look[i],target[i],i===1?10:12,dt)
    const c=cos(this.yaw),s=sin(this.yaw),a=cos(this.pitch),b=sin(this.pitch)
    this.right=[c,0,s]
    this.up=[s*b,a,-c*b]
    this.back=[-s*a,b,c*a]
    this.lead=approach(this.lead??1.04,tow?-.36:indoors?.24:1.04,9,dt)
    const ahead=this.lead*this.distance/initial.distance
    const focus=add(this.look,[s*ahead,.847,-c*ahead])
    this.eye=add(focus,scale(this.back,this.distance))
    const [u,v,w]=[this.right,this.up,this.back]
    const view=[u[0],v[0],w[0],0,u[1],v[1],w[1],0,u[2],v[2],w[2],0,
      -dot(this.eye,u),-dot(this.eye,v),-dot(this.eye,w),1]
    this.fy=3.79*Math.min(1,Math.sqrt(width/height+.24))
    this.fx=this.fy*height/width
    const z=this.near-this.far
    this.vp=product([this.fx,0,0,0,0,this.fy,0,0,0,0,(this.near+this.far)/z,-1,
      0,0,2*this.near*this.far/z,0],view)
  }
  project(p) {
    const r=sub(p,this.eye)
    const depth=-dot(r,this.back)
    return [(1+this.fx*dot(r,this.right)/Math.max(.05,depth))*this.width*.5,
      (1-this.fy*dot(r,this.up)/Math.max(.05,depth))*this.height*.5,depth]
  }
  // Cast from the camera through a screen pixel onto the first walkable
  // surface beneath it, including ramps, raised quays and both staircases.
  hit(x,y) {
    const dir=unit(add(scale(this.back,-1),add(scale(this.right,(x*2/this.width-1)/this.fx),
      scale(this.up,(1-y*2/this.height)/this.fy))))
    const first=(this.eye[1]-2.12)/-dir[1], end=(this.eye[1]+.085)/-dir[1]
    if (dir[1]>=0) return null
    for (let t=first;t<end;t+=.037) {
      const px=this.eye[0]+t*dir[0],pz=this.eye[2]+t*dir[2]
      const h=ground(px,pz)
      if (h!==null && this.eye[1]+dir[1]*t<h+.036) return [px,pz]
    }
    return null
  }
  visible(center,extent) {
    const r=sub(center,this.eye), z=-dot(r,this.back)
    const reach=axis=>Math.abs(axis[0])*extent[0]+Math.abs(axis[1])*extent[1]+Math.abs(axis[2])*extent[2]
    const edge=z+reach(this.back)
    return edge>0 && (Math.abs(dot(r,this.up))-reach(this.up))*this.fy<edge &&
      (Math.abs(dot(r,this.right))-reach(this.right))*this.fx<edge
  }
  // Clip the segment from the shoulder to the camera against a solid's
  // bounds. The padding keeps a running character's arms in clear view.
  obstructed(center,extent,hero,pad=.39) {
    let lo=0, hi=1
    for (let i=0;i<3;i++) {
      const start=hero[i]+(i===1?.59:0)
      const dir=this.eye[i]-start
      const delta=center[i]-start
      const radius=extent[i]+(i===1?.1:pad)
      if (Math.abs(dir)<.00001) {
        if (Math.abs(delta)>radius) return false
      } else {
        const a=(delta-radius)/dir,b=(delta+radius)/dir
        lo=Math.max(lo,Math.min(a,b))
        hi=Math.min(hi,Math.max(a,b))
        if (lo>hi) return false
      }
    }
    return true
  }
}
