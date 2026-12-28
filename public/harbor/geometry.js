// Small mesh builder for the harbour. Vertices carry local texture coordinates,
// so grain stays fixed to each boat, shutter and planked walkway as it moves.
export const M = { plain:0, stone:1, wood:2, lime:3, iron:4, tile:5, fire:6, rock:7, cloth:8, brass:9, window:10, flag:15, breaker:16 }
export const tau = Math.PI*2
export const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const scale = (v,k) => [v[0]*k,v[1]*k,v[2]*k]
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const unit = a => scale(a,1/(Math.hypot(...a)||1))
export const mix = (a,b,k) => add(scale(a,1-k),scale(b,k))
export function tint(color,f) {
  const byte = shift => Math.min(255,Math.round((color>>shift&255)*f))
  return byte(16)<<16 | byte(8)<<8 | byte(0)
}
export function random(seed) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}

// Column-major transforms with Y up. Yaw is about the vertical axis.
export function matrix(x=0,y=0,z=0,yaw=0,pitch=0,roll=0) {
  const a=Math.cos(pitch), b=Math.sin(pitch), c=Math.cos(yaw), d=Math.sin(yaw)
  const e=Math.cos(roll), f=Math.sin(roll)
  return [c*e+b*d*f,a*f,-d*e+b*c*f,0,-c*f+b*d*e,a*e,d*f+b*c*e,0,a*d,-b,a*c,0,x,y,z,1]
}
export function product(a,b) {
  const r=[]
  for (let j=0;j<16;j+=4) for (let i=0;i<4;i++) {
    r.push(a[i]*b[j]+a[4+i]*b[j+1]+a[8+i]*b[j+2]+a[12+i]*b[j+3])
  }
  return r
}
function basis(axis) {
  const u=unit(cross(Math.abs(axis[1])<.9 ? [0,1,0] : [0,0,1],axis))
  return [u,cross(axis,u)]
}
const faceAxes = n => Math.abs(n[1])>.68 ? [0,2] : Math.abs(n[0])>.68 ? [2,1] : [0,1]
export class Mesh {
  constructor(seed=42) {
    this.random=random(seed)
    this.frame=matrix()
    this.v=new Float32Array(16384)
    this.i=new Uint32Array(4096)
    this.count=this.size=0
    this.min=[Infinity,Infinity,Infinity]
    this.max=[-Infinity,-Infinity,-Infinity]
  }
  finish() {
    return {v:this.v.subarray(0,this.size*12), i:this.i.subarray(0,this.count),
      center:mix(this.min,this.max,.5), extent:scale(sub(this.max,this.min),.5)}
  }
  local(transform,draw) {
    const parent=this.frame
    this.frame=product(parent,transform)
    draw()
    this.frame=parent
  }
  at(x,y,z,yaw,draw) { this.local(matrix(x,y,z,yaw),draw) }
  vertex(p,n,color,material,u,v) {
    let k=this.size++*12
    if (k+12>this.v.length) {
      const buf=new Float32Array(this.v.length*2)
      buf.set(this.v)
      this.v=buf
    }
    const a=this.v,m=this.frame
    for (let j=0;j<3;j++) {
      const x=m[j]*p[0]+m[4+j]*p[1]+m[8+j]*p[2]+m[12+j]
      this.min[j]=Math.min(this.min[j],x)
      this.max[j]=Math.max(this.max[j],x)
      a[k++]=x
    }
    for (let j=0;j<3;j++) a[k++]=m[j]*n[0]+m[4+j]*n[1]+m[8+j]*n[2]
    a[k++]=(color>>16&255)/255
    a[k++]=(color>>8&255)/255
    a[k++]=(color&255)/255
    a[k++]=material
    a[k++]=u
    a[k]=v
  }
  tri(a,b,c) {
    if (this.count+3>this.i.length) {
      const i=new Uint32Array(this.i.length*2)
      i.set(this.i)
      this.i=i
    }
    this.i[this.count++]=a
    this.i[this.count++]=b
    this.i[this.count++]=c
  }
  face(points,color,mat=0,axes,offset=0) {
    const n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])))
    const [u,v]=axes || faceAxes(n), k=this.size
    for (let i=0;i<points.length;i++) {
      const p=points[i]
      this.vertex(p,n,color,mat,p[u]+offset,p[v]+offset*.73)
      if (i>=2) this.tri(k,k+i-1,k+i)
    }
  }
  box(x,y,z,w,h,d,color,mat=0) {
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,a=z-d/2
    const off=mat===M.wood ? this.random()*10 : 0
    const A=[l,b,a],B=[r,b,a],C=[r,b,f],D=[l,b,f]
    const E=[l,t,a],F=[r,t,a],G=[r,t,f],H=[l,t,f]
    const top=mat===M.wood && d>w ? [2,0] : [0,2]
    const side=mat===M.wood && h>d ? [1,2] : [2,1]
    const front=mat===M.wood && h>w ? [1,0] : [0,1]
    this.face([E,H,G,F],color,mat,top,off)
    this.face([A,B,C,D],color,mat,top,off)
    this.face([D,C,G,H],color,mat,front,off)
    this.face([B,A,E,F],color,mat,front,off)
    this.face([A,D,H,E],color,mat,side,off)
    this.face([C,B,F,G],color,mat,side,off)
  }
  // Individually chipped stones. The upper bevel catches low glancing light.
  block(x,y,z,w,h,d,color,bevel=.034,mat=M.stone,base=true) {
    const r=this.random
    const cut=Math.min(w*.17,d*.17,bevel*1.6)
    const b=Math.min(cut,h*.45,bevel)
    const l=x-w*.5,t=z-d*.5,e=x+w*.5,s=z+d*.5
    const k=()=>cut*(.41+r()*1.34)
    const points=[[l,t+k()],[l,s-k()],[l+k(),s],[e-k(),s],[e,s-k()],[e,t+k()],[e-k(),t],[l+k(),t]]
    const a=[],c=[],u=[]
    const offset=r()*8
    for (const [px,pz] of points) {
      const j=b*(.44+r()*.65)
      const dx=px<x ? j : -j, dz=pz<z ? j : -j
      const u1=px+(r()-.5)*b*.46,v1=pz+(r()-.5)*b*.46
      a.push([u1,y-h,v1])
      c.push([u1,y-j,pz])
      u.push([u1+dx,y+(r()-.5)*b*.47,v1+dz])
    }
    this.face(u,color,mat,[0,2],offset)
    for (let i=0;i<8;i++) {
      const j=(i+1)%8
      this.face([c[i],c[j],u[j],u[i]],tint(color,1.08),mat,undefined,offset)
      if (base) this.face([a[i],a[j],c[j],c[i]],color,mat,undefined,offset)
    }
  }
  rod(a,b,r,color,mat=0,r2=r,sides=10,caps=true,smooth=true) {
    const axis=unit(sub(b,a)), [u,v]=basis(axis)
    const height=Math.hypot(...sub(b,a))
    const s=[],t=[],k=this.size
    for (let i=0;i<=sides;i++) {
      const q=tau*i/sides
      const dir=add(scale(u,Math.cos(q)),scale(v,Math.sin(q)))
      const p=add(a,scale(dir,r)), end=add(b,scale(dir,r2))
      const n=unit(add(scale(dir,height),scale(axis,r-r2)))
      if (i<sides) { s.push(p); t.push(end) }
      if (!smooth) continue
      this.vertex(p,n,color,mat,0,q*r)
      this.vertex(end,n,color,mat,height,q*r2)
      const j=k+2*i
      if (i>0) { this.tri(j-2,j,j+1); this.tri(j-2,j+1,j-1) }
    }
    if (!smooth) for (let i=0;i<sides;i++) {
      const j=(i+1)%sides
      this.face([s[i],s[j],t[j],t[i]],color,mat)
    }
    if (caps) {
      if (r>0) this.face(s.reverse(),color,mat)
      if (r2>0) this.face(t,color,mat)
    }
  }
  cylinder(x,y,z,r,h,color,mat=0,rTop=r,sides=12) {
    this.rod([x,y,z],[x,y+h,z],r,color,mat,rTop,sides)
  }
  // Curves share rings across neighbouring segments. A low side count keeps
  // the fishing nets and coiled lines cheap enough for the moving camera.
  tube(points,r,color,mat=0,sides=5,loop=false) {
    const count=points.length, k=this.size
    let previous, distance=0
    for (let i=0;i<count;i++) {
      const a=points[i===0 && !loop ? 0 : (i+count-1)%count]
      const b=points[i===count-1 && !loop ? i : (i+1)%count]
      const axis=unit(sub(b,a))
      const u=previous ? unit(cross(previous,axis)) : basis(axis)[0]
      previous=cross(axis,u)
      if (i) distance+=Math.hypot(...sub(points[i],a))
      for (let j=0;j<sides;j++) {
        const q=tau*j/sides
        const n=add(scale(u,Math.cos(q)),scale(previous,Math.sin(q)))
        this.vertex(add(points[i],scale(n,r)),n,color,mat,distance,q*r)
        if (!loop && i===0) continue
        const p=k+((i+count-1)%count)*sides, t=k+i*sides, next=(j+1)%sides
        this.tri(p+j,p+next,t+j)
        this.tri(t+j,p+next,t+next)
      }
    }
  }
  rope(a,b,sag,r,color,segments=12) {
    const points=[]
    for (let i=0;i<=segments;i++) {
      const t=i/segments, p=mix(a,b,t)
      p[1]-=4*t*(1-t)*sag
      points.push(p)
    }
    this.tube(points,r,color,M.wood)
  }
  ring(p,axis,r,thick,color,mat=0,n=20) {
    const [a,b]=basis(unit(axis)), line=[]
    for (let i=0;i<n;i++) {
      const t=tau*i/n
      line.push(add(p,add(scale(a,r*Math.sin(t)),scale(b,r*Math.cos(t)))))
    }
    this.tube(line,thick,color,mat,6,true)
  }
  ball(p,rx,ry,rz,color,mat=0,n=10) {
    const k=this.size, rows=Math.ceil(n*.55)
    for (let j=0;j<=rows;j++) {
      const b=Math.PI*(j/rows-.5)
      for (let i=0;i<n;i++) {
        const a=tau*i/n
        const x=Math.sin(a)*Math.cos(b), y=Math.sin(b), z=Math.cos(a)*Math.cos(b)
        const normal=unit([x/rx,y/ry,z/rz])
        this.vertex(add(p,[rx*x,ry*y,rz*z]),normal,color,mat,a*rx,b*ry)
        const l=k+j*n+i,h=k+j*n+(i+1)%n
        if (j) { this.tri(l-n,h-n,l); this.tri(l,h-n,h) }
      }
    }
  }
}
