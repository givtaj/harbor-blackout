import * as shader from './shaders.js'
import { matrix, random, unit, dot, cross, add, sub, scale, mix } from './geometry.js'
import { ground, high, light, stand, surfaces, ferry, onDeck, clamp, works, panels, region, inside, slide } from './terrain.js'
import { buildGear, crank, signalBoat } from './gear.js'
import { gangplank } from './models.js'
import { buildWorld } from './world.js'
import { Camera, approach, turn } from './camera.js'
import { articulate, articulateSailor, lensMesh } from '../crossing/runner.js'

function program(gl,vs,fs) {
  const id=gl.createProgram()
  for (const [source,type] of [[vs,gl.VERTEX_SHADER],[fs,gl.FRAGMENT_SHADER]]) {
    const s=gl.createShader(type)
    gl.shaderSource(s,source)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(id,s)
    gl.deleteShader(s)
  }
  gl.linkProgram(id)
  if (!gl.getProgramParameter(id,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(id))
  const u={}
  for (let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++) {
    const name=gl.getActiveUniform(id,i).name.replace(/\[0\]$/,'')
    u[name]=gl.getUniformLocation(id,name)
  }
  return {use:()=>gl.useProgram(id),u}
}

function texture(gl,unit,width,height,bytes,{depth=false,linear=false,mips=false}={}) {
  const id=gl.createTexture()
  gl.activeTexture(gl.TEXTURE0+unit)
  gl.bindTexture(gl.TEXTURE_2D,id)
  const filter=linear?gl.LINEAR:gl.NEAREST
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:filter)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  if (mips) {
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
    gl.generateMipmap(gl.TEXTURE_2D)
  } else {
    gl.texImage2D(gl.TEXTURE_2D,0,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,width,height,0,
      depth?gl.DEPTH_COMPONENT:gl.RGBA,depth?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,bytes)
  }
  return id
}

function framebuffer(gl,w,h,shadow=false,unit=3) {
  const id=gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER,id)
  const depth=texture(gl,shadow?unit:5,w,h,null,{depth:true,linear:shadow})
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0)
  let color
  if (shadow) {
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
  } else {
    color=texture(gl,4,w,h,null,{linear:true})
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0)
  }
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete scene target')
  return {id,release(){ gl.deleteFramebuffer(id); gl.deleteTexture(depth); if(color) gl.deleteTexture(color) }}
}

// Keep the depth buffer available for the searchlight and contact shadows
// after resolving subpixel rigging, masonry edges and rain streaks.
function sceneTarget(gl,w,h,antialias) {
  const resolved=framebuffer(gl,w,h)
  const single={...resolved,resolve(){}}
  if (!antialias) return single
  const formats=[gl.RGBA8,gl.DEPTH_COMPONENT24]
  const available=formats.map(f=>gl.getInternalformatParameter(gl.RENDERBUFFER,f,gl.SAMPLES))
  const samples=[4,2].find(n=>available.every(options=>options.includes(n)))
  if (!samples) return single
  const id=gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER,id)
  const targets=formats.map((format,index)=>{
    const target=gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER,target)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,w,h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,index?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,target)
    return target
  })
  const release=()=>{
    targets.forEach(buffer=>gl.deleteRenderbuffer(buffer))
    gl.deleteFramebuffer(id)
  }
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
    release()
    return single
  }
  return {
    id,
    resolve() {
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,resolved.id)
      gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)
    },
    release(){ release(); resolved.release() }
  }
}

function buffer(gl,size,layout,instanced=false) {
  const vao=gl.createVertexArray()
  gl.bindVertexArray(vao)
  const vbo=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
  let offset=0
  for (const [i,n] of layout.entries()) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,n,gl.FLOAT,false,size*4,offset)
    if (instanced) gl.vertexAttribDivisor(i,1)
    offset+=n*4
  }
  return {vao,vbo,upload(v,dynamic=false) {
    gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
    gl.bufferData(gl.ARRAY_BUFFER,v,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
  }}
}
function upload(gl,mesh,actor=false) {
  const v=actor ? buffer(gl,10,[3,3,3,1]) : buffer(gl,12,[3,3,3,1,2])
  v.upload(mesh.v)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.i,gl.STATIC_DRAW)
  const type=actor?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT, count=mesh.i.length
  return { ...v,draw() {
    gl.bindVertexArray(v.vao)
    gl.drawElements(gl.TRIANGLES,count,type,0)
  }}
}

// Distance from the shoreline. A two-pass distance transform makes the
// moving foam hug real seawalls and breakwaters throughout the level.
function coastline() {
  const n=512, dist=new Float32Array(n*n).fill(40)
  const rgba=new Uint8Array(n*n*4)
  const land=surfaces.filter(s=>s[6]==='stone')
  for (let z=0;z<n;z++) for (let x=0;x<n;x++) {
    const p=z*n+x
    const u=(x+.5)/8-32, v=(z+.5)/8-32
    if (land.some(([,a,b,c,d])=>u>=a && u<=b && v>=c && v<=d)) dist[p]=0
    else if (ground(u,v)!==null) dist[p]=9
    if (x && z) dist[p]=Math.min(dist[p],dist[p-1]+1,dist[p-n]+1,dist[p-n-1]+1.414,dist[p-n+1]+1.414)
  }
  for (let i=n*n-n-2;i>0;i--) {
    dist[i]=Math.min(dist[i],dist[i+1]+1,dist[i+n]+1,dist[i+n+1]+1.414,dist[i+n-1]+1.414)
  }
  for(let i=0;i<dist.length;i++) rgba[4*i]=Math.min(255,dist[i]*8)
  return rgba
}
// Four nearest bulbs per half-metre tile, independent of the current
// viewport. A camera move cannot suddenly swap a lamp in or out of view.
function lightTiles(lights) {
  const ids=new Uint8Array(96*96*4)
  const closest=new Float32Array(4)
  for (let z=0;z<96;z++) for (let x=0;x<96;x++) {
    const offset=(z*96+x)*4
    closest.fill(Infinity)
    for (let i=0;i<lights.length;i++) {
      const [a,,b,p]=lights[i]
      const cost=((x/2+.25-24-a)**2+(z/2+.25-24-b)**2)/p
      if (cost>=closest[3]) continue
      let k=3
      while (k>0 && cost<closest[k-1]) {
        closest[k]=closest[k-1]
        ids[offset+k]=ids[offset+k-1]
        k--
      }
      closest[k]=cost
      ids[offset+k]=i
    }
  }
  return ids
}
function ocean(gl) {
  const n=264, vertices=new Float32Array((n+1)**2*2), indices=new Uint32Array(6*n*n)
  let index=0
  for (let z=0;z<=n;z++) for (let x=0;x<=n;x++) {
    const j=z*(n+1)+x
    vertices[2*j]=(x-n/2)*.25
    vertices[2*j+1]=(z-n/2)*.25
    if (x<n && z<n) {
      indices[index++]=j; indices[index++]=j+n+1; indices[index++]=j+1
      indices[index++]=j+1; indices[index++]=j+n+1; indices[index++]=j+n+2
    }
  }
  const water=buffer(gl,2,[2])
  water.upload(vertices)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
  return ()=>{
    gl.bindVertexArray(water.vao)
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0)
  }
}
function instance(gl,data) {
  const b=buffer(gl,4,[4],true)
  if (data) b.upload(data)
  return updated=>{
    if (updated) b.upload(updated,true)
    gl.bindVertexArray(b.vao)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,(updated??data).length/4)
  }
}
// Spray is emitted in metres and keeps its world position while the camera
// moves. Footfalls only spawn new droplets when the leading boot comes down.
function sprayCloud(gl) {
  const rng=random(9927)
  const capacity=1900
  const particles=new Float32Array(capacity*4),gpu=buffer(gl,4,[4])
  const active=[]
  let lastZone
  function burst(time,x,y,z,n,energy,dx,dz) {
    for (let i=0;i<n;i++) {
      if (active.length===capacity) return
      const a=rng()*Math.PI*2,l=energy*(.31+rng()*1.04)
      active.push({time,x,y,z,dx:dx+l*sin(a),dz:dz+l*cos(a),vy:energy*(1.46+1.86*rng()),
        size:.009+.047*rng()**2})
    }
  }
  return (time,dt,p,bodies,zone)=>{
    if (zone!==lastZone){active.length=0;lastZone=zone}
    const sailing=zone==='ship'
    if(sailing) {
      // Split the flow into sub-frame droplets. The bilge discharge clears
      // the rail while a broken hose splashes back down onto the deck.
      if(p.boat.pumping)for(let k=0;k<dt*240&&active.length<capacity;k++){
        active.push({time:time-k/240,x:6.06,y:1.3,z:-.58,
          dx:1.38+rng()*.42,vy:-.77-rng()*.33,dz:(rng()-.5)*.49,
          floor:-.56,size:.041+rng()*.035})
      }
      if(p.boat.leak)for(let k=0;k<dt*370&&active.length<capacity;k++){
        active.push({time:time-k/370,x:5.29,y:1.02,z:.16,
          dx:-.94+rng()*1.08,vy:2.55+rng()*1.84,dz:1.18+rng()*1.05,
          floor:.405,size:.016+rng()*.044})
      }
    }
    function footfall(actor) {
      const beat=Math.floor((actor.stride+.045)/Math.PI)
      if (actor.speed>.09 && beat!==actor.footstep && !actor.movement?.roll && !actor.movement?.fall) {
        const side=beat%2?-.111:.111
        const x=actor.x+cos(actor.yaw)*side+sin(actor.yaw)*.34
        const z=actor.z-sin(actor.yaw)*side+cos(actor.yaw)*.34
        const strength=actor.y<.14 ? .57+p.wave*.66 : .386
        burst(time,x,actor.y+.037,z,Math.round((12+24*actor.speed)*strength),strength,-sin(actor.yaw)*.79,-cos(actor.yaw)*.79)
      }
      actor.footstep=beat
    }
    footfall(p)
    for (const b of bodies) if (b.visible) footfall(b)
    for (const sign of [-1,1]) {
      if (sailing) {
        const a=p.boat.engine
        if(rng()<dt*(5+19*a))burst(time,6.17+rng(),-.47,sign*(1.97+rng()),21,1.52+.66*a,1.74+a,.49*sign)
        if(rng()<dt*(3+11*a))burst(time,-7.85+rng(),-.36,sign*(1.83+rng()),24,1.53+.68*a,1.15,.88*sign)
      } else if (rng()<dt*(6+p.wave*11)) {
        const x=-7.65+rng()*11.12
        const energy=.78+rng()*.82+p.wave*.59
        burst(time,x,-.36,sign*(2.61+rng()*.22),Math.round(32*energy),energy,.32,-.41*sign)
      }
    }
    let k=0
    for (let i=active.length-1;i>=0;i--) {
      const a=active[i],t=time-a.time,h=(a.vy-5.8*t)*t
      if (a.floor!=null ? a.y+h<a.floor : h<-.06) {
        active[i]=active.at(-1)
        active.pop()
        continue
      }
      particles[k++]=a.x+(a.dx+.39*t)*t
      particles[k++]=a.y+h
      particles[k++]=a.z+a.dz*t
      particles[k++]=a.size*(a.floor==null?Math.min(1,.17+Math.max(0,h)*9.):1-.68*t)
    }
    if(sailing&&p.boat.exhaust) {
      // The stack is fixed in deck coordinates. Follow the wind as the
      // hull gathers speed. Negative sizes select the soft smoke shader.
      const power=p.boat.engine
      for(let j=0;j<19&&k<particles.length;j++) {
        const age=(time*.651+j/19)%1
        if(age>power*2.35)continue
        particles[k++]=.56+age*(1.71+power*1.63)*age+.103*sin(time*4+10*j)
        particles[k++]=3.87+age*(2.28+.28*sin(9*j))
        particles[k++]=-2.57+age*(.73+.33*cos(5*j))
        particles[k++]=-(.01+age)
      }
    }
    if (!k) return
    gpu.upload(particles.subarray(0,k),true)
    gl.bindVertexArray(gpu.vao)
    gl.drawArrays(gl.POINTS,0,k/4)
  }
}
const identity=matrix()
const moon=unit([-.43,.81,-.56])
function sunlight() {
  const a=scale(unit(cross([0,1,0],moon)),1/30)
  const b=scale(unit(cross(moon,a)),1/30)
  const c=scale(moon,-1/45)
  return [a[0],b[0],c[0],0,a[1],b[1],c[1],0,a[2],b[2],c[2],0,0,0,0,1]
}

function updateActor(p,state,dt) {
  const reset=!p.beam || Math.hypot(p.x-state.x,p.z-state.z)>2.5
  if(reset)p.movement=null
  const next=reset ? (a,b)=>b : (a,b,k)=>approach(a,b,k,dt)
  const yaw=Math.atan2(state.dx,state.dz)
  p.yaw=reset ? yaw : turn(p.yaw,yaw,18,dt)
  p.x=next(p.x,state.x,47)
  p.z=next(p.z,state.z,47)
  p.y=next(p.y,state.y+(state.indoors?.049:.022),33)
  p.speed=next(p.speed,state.speed,21)
  p.stride=next(p.stride,state.stride,47)
  p.wave=next(p.wave,state.wave,14)
  const toCrest=state.timeToWave
  const progress=state.surgePhase??clamp((toCrest>4500 ? 9000-toCrest : -toCrest)/1850,-1,1)
  p.tide=next(p.tide,progress,14)
  const goal=[state.beam[0],(ground(...state.beam)??0)+(state.tracking?.69:.05),state.beam[1]]
  p.beam=reset ? goal : mix(p.beam,goal,1-Math.exp(-dt*14))
  if (state.carrying) p.lens=[p.x+sin(p.yaw)*.577,p.y+1.228,p.z+cos(p.yaw)*.577]
  else if (state.lens) p.lens=[state.lens[0],ground(...state.lens)+.39,state.lens[1]]
  else p.lens=[stand[0],high+1.466,stand[1]]
}
const {sin,cos}=Math
const scales=[0,.01038,.00956,.00978,.0106,.00984,.01012,.01041,.00954,.01028,.00987]
function updateMate(p,state,dt,age,deckHeight,extension,bars) {
  const reset=p.x===undefined || Math.hypot(p.x-state.x,p.z-state.z)>2.5 || state.stride<p.lastStride
  if(reset)p.movement=null
  const move=clamp(age??0,0,extension?140:66)*.00585*state.speed
  const [x,z]=!move?[state.x,state.z]:extension?
    extension.step(state.zone,[state.x,state.z],move*state.dx,move*state.dz,bars):
    slide([state.x,state.z],move*state.dx,move*state.dz)
  const delta=Math.hypot(x-state.x,z-state.z)
  const cadence=extension?2*Math.PI/(state.speed*5.85>4?2.45:1.88):Math.PI
  const next=reset ? (a,b)=>b : (a,b,rate)=>approach(a,b,rate,dt)
  const yaw=Math.atan2(state.dx,state.dz)
  p.yaw=reset ? yaw : turn(p.yaw,yaw,18,dt)
  p.x=next(p.x,x,29)
  p.z=next(p.z,z,29)
  p.area=state.area??region(x,z)[0]
  p.y=next(p.y,(state.zone?state.y:ground(x,z))+deckHeight(x,z,p.area)+(inside(x,z)?.049:.022),26)
  p.speed=next(p.speed,state.speed,21)
  p.stride=next(p.stride,state.stride+delta*cadence,29)
  p.lastStride=state.stride
  p.progress=next(p.progress,state.progress??0,26)
  p.activity=state.activity
  p.cargo=state.cargo
}

// Measure both ankle positions against the actual stair treads.
function footing(p,scale) {
  if (p.area!=='Steps' && p.area!=='Tower steps') return
  return (u,v)=>{
    const fx=p.x+(cos(p.yaw)*u+sin(p.yaw)*(v+6))*scale
    const fz=p.z+(-sin(p.yaw)*u+cos(p.yaw)*(v+6))*scale
    const floor=ground(fx,fz)
    return floor===null?0:clamp((Math.ceil(floor/.14)*.14-p.y+.02)/scale,-8,26)
  }
}
function jointMatrix(j,x,y,z,s) {
  return [j[0]*s,j[1]*s,j[2]*s,0,j[3]*s,j[4]*s,j[5]*s,0,j[6]*s,j[7]*s,j[8]*s,0,
    x+j[9]*s,y+j[10]*s,z+j[11]*s,1]
}

// The invitation and results screens deliberately skip frames. Only sample a
// continuously running game. Leave headroom before retrying a costlier setting.
export function renderBudget(touch) {
  const full=touch?1650000:3800000, min=touch?600000:1024000
  let limit=full, samples=!touch, elapsed=0, frames=0, steady=0
  return {
    get antialias(){return samples},
    ratio(pixels,dpr){return Math.min(dpr,2,Math.sqrt(limit/pixels))},
    update(active,dt,pixels) {
      if (!active||dt<=0||dt>.25) {
        elapsed=frames=steady=0
        return
      }
      elapsed+=dt
      frames++
      if (elapsed<3) return
      const fps=frames/elapsed
      elapsed=frames=0
      if (fps<42) {
        steady=0
        if (samples) samples=false
        else limit=Math.min(limit,Math.max(min,Math.min(pixels,limit)*.76))
        return
      }
      steady=fps>=55?steady+1:0
      if (steady>=4) {
        steady=0
        if (limit<full) limit=Math.min(full,Math.ceil(limit/.76))
        else if (!touch && !samples) samples=true
      }
    }
  }
}

export async function makeScene(canvas,extension=null) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})
  if (!gl) throw Error('WebGL 2 is unavailable. Enable graphics acceleration in the browser.')
  const atlas=new Image()
  atlas.src=new URL('./materials.png',import.meta.url).href
  const solid=program(gl,shader.objectVS,shader.objectFS)
  const water=program(gl,shader.waterVS,shader.waterFS)
  const shadow=program(gl,shader.shadowVS,shader.shadowFS)
  const glow=program(gl,shader.glowVS,shader.glowFS)
  const rain=program(gl,shader.rainVS,shader.rainFS)
  const spray=program(gl,shader.sprayVS,shader.sprayFS)
  const post=program(gl,shader.fullVS,shader.postFS)
  const world=buildWorld()
  const meshes={...buildGear(),...extension?.meshes()}
  const gear=Object.fromEntries(Object.entries(meshes).map(([key,m])=>[key,upload(gl,m)]))
  const groups=world.groups.map(mesh=>({name:mesh.name,center:mesh.center,extent:mesh.extent,gpu:upload(gl,mesh)}))
  const {lights,boats}=world
  const lamp=upload(gl,world.lamp), large=upload(gl,world.large), small=upload(gl,world.small)
  const deck=upload(gl,world.ferry), bridge=upload(gl,gangplank(1.59,1.49)), stern=upload(gl,gangplank(1.19,1.55))
  const drawSea=ocean(gl)
  const drawGlow=instance(gl)
  const drawSpray=sprayCloud(gl)
  const rng=random(33)
  const rainSeeds=new Float32Array(3620*4)
  for (let i=0;i<rainSeeds.length;i++) rainSeeds[i]=rng()*(i%4===3 ? 1 : 26)
  const drawRain=instance(gl,rainSeeds)
  texture(gl,1,512,512,coastline(),{linear:true})
  const plans=new Map()
  let currentZone
  function selectLights(zone) {
    if (zone===currentZone) return
    if (!plans.has(zone)) {
      const lamps=zone==='quay'?lights:extension.lightPlan(zone)
      plans.set(zone,{grid:texture(gl,2,96,96,lightTiles(lamps)),bulbs:new Float32Array(lamps.flat())})
    }
    const {grid,bulbs}=plans.get(zone)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D,grid)
    for (const program of [water,solid]) {
      program.use()
      gl.uniform4fv(program.u.lights,bulbs)
    }
    currentZone=zone
  }
  const sun=sunlight()
  framebuffer(gl,2048,2048,true)
  gl.viewport(0,0,2048,2048)
  gl.enable(gl.DEPTH_TEST)
  gl.clear(gl.DEPTH_BUFFER_BIT)
  shadow.use()
  gl.uniformMatrix4fv(shadow.u.sun,false,sun)
  for (const b of groups) if (b.name!=='distant') b.gpu.draw()
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  await atlas.decode()
  texture(gl,0,0,0,atlas,{linear:true,mips:true})

  for (const program of [water,solid,post]) {
    const u=program.u
    program.use()
    for (const [i,name] of ['atlas','shore','lightGrid','shadowMap','scene','depth','actorShadow'].entries()) {
      if (u[name]) gl.uniform1i(u[name],i)
    }
    if (u.sun) gl.uniformMatrix4fv(u.sun,false,sun)
    if (u.moon) gl.uniform3fv(u.moon,moon)

  }
  // Reuse the exact posed meshes after the color pass to cast a moving
  // silhouette onto the steps, planks and cobbles beneath each character.
  const caster=program(gl,shader.casterVS,shader.shadowFS)
  const mapSize=1024, mapRadius=12
  const contact=framebuffer(gl,mapSize,mapSize,true,6)
  const casts=[]
  function movingShadows(x,z) {
    const k=1/mapRadius, texels=mapSize*k/2
    const a=Math.round(x*texels)/texels,b=Math.round(z*texels)/texels
    const lightVP=[k,0,0,0, -.54*k,.61*k,-.102,0, 0,k,0,0, -a*k,-b*k,0,1]
    gl.bindFramebuffer(gl.FRAMEBUFFER,contact.id)
    gl.viewport(0,0,mapSize,mapSize)
    gl.enable(gl.DEPTH_TEST)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    caster.use()
    gl.uniformMatrix4fv(caster.u.sun,false,lightVP)
    for(let i=0;i<casts.length;i+=2) {
      gl.uniformMatrix4fv(caster.u.model,false,casts[i+1])
      casts[i].draw()
    }
    casts.length=0
    gl.disable(gl.DEPTH_TEST)
    gl.viewport(0,0,canvas.width,canvas.height)
    return lightVP
  }
  const actors=new WeakMap(), hems=[]
  const camera=new Camera()
  const player={}
  const partner={}
  // Key the ferry rigs by seat, not list position. Removing a guest or
  // switching spectator target must not move another coat between rigs.
  const partners=Array.from({length:extension?.capacity??0},()=>({}))
  const crew=Array.from({length:extension?.seats??works.length},()=>({}))
  let target,last=0,time=0
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const budget=renderBudget(matchMedia('(pointer:coarse)').matches)
  let multisampled
  function resize() {
    const ratio=budget.ratio(innerWidth*innerHeight,devicePixelRatio)
    const w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio)
    if (target && canvas.width===w && canvas.height===h && multisampled===budget.antialias) return
    canvas.width=w; canvas.height=h
    target?.release()
    multisampled=budget.antialias
    target=sceneTarget(gl,w,h,multisampled)
  }
  const su=solid.u
  function drawGear(name,transform,shadow=false) {
    if(shadow)casts.push(gear[name],transform)
    gl.uniformMatrix4fv(su.model,false,transform)
    gear[name].draw()
  }
  function body(actor,x,y,z,options) {
    gl.uniform1i(su.actor,actor)
    const s=scales[actor]
    // The character rig is in centimetres, the cargo is in metres.
    const load=options.cargo ? j=>{
      const m=jointMatrix(j,x,y,z,s)
      for (let k=0;k<12;k++) m[k]/=.01
      gl.uniform1i(su.actor,0)
      drawGear('kit'+(actor-3),m)
      gl.uniform1i(su.actor,actor)
    } : undefined
    const drawPart=(mesh,j)=>{
      // Only the coat hem deforms. Keep one streaming buffer for each actor.
      let model
      if (mesh.dynamic || (!extension && mesh.v.length===48*11*10)) {
        if (!hems[actor]) hems[actor]=upload(gl,mesh,true)
        else hems[actor].upload(mesh.v,true)
        model=hems[actor]
      } else {
        if (!actors.has(mesh)) actors.set(mesh,upload(gl,mesh,true))
        model=actors.get(mesh)
      }
      const transform=jointMatrix(j,x,y,z,s)
      casts.push(model,transform)
      gl.uniformMatrix4fv(su.model,false,transform)
      model.draw()
    }
    const pose={...options,outfit:actor,scale:s,load,phase:options.stride||0,footing:footing(options,s)}
    if (!extension) return articulate(drawPart,pose)
    pose.yaw=options.movement.yaw
    const action=options.movement
    if(!action.strike)action.trail=null
    const accessory=(name,joint)=>{
      const m=jointMatrix(joint,x,y,z,s)
      for (let k=0;k<12;k++) m[k]/=s
      gl.uniform1i(su.actor,0)
      drawGear(name,m)
      casts.push(gear[name],m)
      if(name==='hookF'&&action.strike>.16&&action.strike<.83) {
        const tip=[0,1,2].map(i=>m[i+12]+1.255*m[i+8]+.088*m[4+i])
        const trail=action.trail??=[]
        trail.unshift({tip,time})
        while(time-trail.at(-1).time>.063||trail.length>7)trail.pop()
        for(let i=1;i<trail.length;i++){
          const start=trail[i-1].tip,delta=sub(trail[i].tip,start)
          const length=Math.hypot(...delta)
          if(length<.012 || length>.99)continue
          const t=matrix(...start,Math.atan2(delta[0],delta[2]),-Math.asin(delta[1]/length))
          for(let j=0;j<3;j++){
            t[j]*=1-(i-1)/7;t[j+4]*=1-(i-1)/7;t[j+8]*=length
          }
          drawGear('arcF',t)
        }
      }
      gl.uniform1i(su.actor,actor)
    }
    articulateSailor(drawPart,accessory,pose)
  }
  const lensGPU=upload(gl,lensMesh,true)

  function paint(state,now) {
    selectLights(extension?state.zone:'quay')
    const room=extension&&state.zone!=='quay'
    if(extension&&(player.zone!==state.zone||player.runner!==state.id)) {
      player.runner=state.id;player.movement=null;player.x=undefined
      player.zone=state.zone;player.beam=null;player.pack=null;camera.look=null
      partner.x=undefined
      for(const b of [...crew,...partners])b.x=undefined
    }
    const frozen=state.phase==='paused' || state.phase==='lost' || state.phase==='won'
    const interval=last?(now-last)/1000:0
    const dt=last?Math.min(.075,Math.max(0,interval)):.016
    last=now
    const sailing=extension&&state.phase==='won'&&state.zone==='ship'
    const animate=!frozen || sailing&&!reduced.matches
    if (animate) time+=dt
    budget.update(!document.hidden && (state.phase==='playing' || state.phase==='roam'),
      interval,canvas.width*canvas.height)
    resize()
    // Both gangplanks hinge at the quay. The deck, gangplank and runner
    // share one heave and pitch, with the player fixed in deck coordinates.
    const heave=.052*sin(time*1.72), pitch=.017*sin(time*1.31), roll=.028*cos(time*1.82)
    const lift=(px,pz)=>heave+(px-ferry[0])*sin(roll)-(pz-ferry[2])*sin(pitch)
    const port=lift(3.24,7.81), aft=lift(4.67,11.12)
    function deckHeight(x,z,area) {
      if (room) return 0
      if (onDeck(x,z)) return .035+lift(x,z)
      if (area==='Gangplank') return .047+port*(x-1.8)/1.44
      if (area==='Stern ramp') return .047+aft*(12.15-z)/1.03
      return 0
    }
    const offset=deckHeight(state.x,state.z,state.area)
    updateActor(player,offset ? {...state,y:state.y+offset} : state,dt)
    const bars=extension&&!room?state.broken.map(i=>[...extension.bridges[i].pos,extension.bridges[i].radius]):[]
    if(extension)extension.animate(player,state,state,dt,time)
    for (const [i,b] of state.crew.entries()) {
      if (b.hidden) {crew[i].visible=false;crew[i].label=false;crew[i].x=undefined;continue}
      updateMate(crew[i],b,dt,frozen?0:state.sampleAge,deckHeight,extension,bars)
      if(extension)extension.animate(crew[i],b,state,dt,time)
    }
    const peer=!extension&&state.partner?.online&&!state.partner.hidden?state.partner:null
    const peers=extension?(state.teammates??[]).filter(p=>p.online&&!p.hidden&&!p.out):peer?[peer]:[]
    for(const b of partners)b.visible=false
    partner.visible=false
    const outage=state.night?.fault!=null || room || state.level>0
    for(const other of peers){
      const rig=extension?partners[other.id]:partner
      updateMate(rig,other,dt,frozen?0:state.sampleAge,deckHeight,extension,bars)
      rig.visible=true
      if(extension)extension.animate(rig,other,state,dt,time)
      else if(other.carrying)player.lens=[rig.x+sin(rig.yaw)*.577,rig.y+1.228,rig.z+cos(rig.yaw)*.577]
    }
    for(const b of partners)if(!b.visible)b.x=undefined
    if(!peer)partner.x=undefined
    const {x,y,z,beam,lens,wave}=player, hero=[x,y,z]
    const atBoat=state.joined==='flag' && state.inPosition
    const otherTow=peer?.job==='flag' && peer.inPosition
    const towing=(atBoat || otherTow) && ['ready','haul'].includes(crew[2].activity)
    const follow=extension?.departure(player,state,camera,dt,reduced.matches)
    camera.update(follow??player,dt,innerWidth,innerHeight,state.indoors,atBoat || (state.event==='flag' && !state.speed))
    const {eye,right,up,back,vp}=camera
    function use(name) {
      name.use()
      const u=name.u
      if (u.vp) gl.uniformMatrix4fv(u.vp,false,vp)
      if (u.time) gl.uniform1f(u.time,time)
      if (u.hero) gl.uniform3fv(u.hero,hero)
      if (u.eye) gl.uniform3fv(u.eye,eye)
      if (u.aim) gl.uniform3fv(u.aim,beam)
      if (u.lamp) gl.uniform3fv(u.lamp,light)
      if (u.lens) gl.uniform3fv(u.lens,extension?[0,-9,0]:lens)
      if (u.surge) gl.uniform1f(u.surge,wave)
      if (u.lampOn) gl.uniform1f(u.lampOn,state.indoors || outage?0:1)
      if (u.rightAxis) gl.uniform3fv(u.rightAxis,right)
      if (u.upAxis) gl.uniform3fv(u.upAxis,up)
      if (u.backAxis) gl.uniform3fv(u.backAxis,back)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER,target.id)
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.enable(gl.DEPTH_TEST)
    gl.clearColor(.054,.164,.247,1)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    use(solid)
    const bodies=[...crew,...peers.map(p=>extension?partners[p.id]:partner)]
    const shadows=Array.from({length:8},(_,i)=>bodies[i]?.x==null?[90,90,90]:[bodies[i].x,bodies[i].y,bodies[i].z])
    gl.uniform3fv(su.crew,shadows.flat())
    gl.uniform1f(su.tide,player.tide)
    if(extension) {
      gl.uniform1f(su.weather,room?(state.zone==='ship'?-1:-2):state.level)
      gl.uniform3fv(su.gaps,Array.from({length:3},(_,i)=>{
        const span=extension.bridges[state.broken[i]]
        return !room&&span?[...span.pos,span.radius]:[0,0,0]
      }).flat())
    }
    gl.uniformMatrix4fv(su.model,false,identity)
    gl.uniform1i(su.actor,0)
    const entering=state.indoors || (x>7.03 && x<8.03 && z>-.06 && z<1.86)
    const reveal=entering || camera.obstructed([10.67,2.95,0],[3.32,2.15,3.54],hero)
    const near={west:eye[0]<7.54,east:eye[0]>13.8,north:eye[2]<-3.35,south:eye[2]>3.35}
    if(!room) for (const b of groups) {
      if (!camera.visible(b.center,b.extent) || (reveal && b.name==='roof')) continue
      let cut=90
      if (reveal && Object.hasOwn(near,b.name) &&
          (near[b.name] || (!entering && camera.obstructed(b.center,b.extent,hero)))) cut=high+.33
      if (['village','tower','post'].includes(b.name) && camera.obstructed(b.center,b.extent,hero)) cut=y+.34
      if (b.name==='prop' && b.extent[1]>1.03 && camera.obstructed(b.center,b.extent,hero)) cut=y+1.36
      gl.uniform1f(su.cutHeight,cut)
      b.gpu.draw()
    }
    gl.uniform1f(su.cutHeight,90)
    if(extension)gl.uniform3fv(su.gaps,new Float32Array(9))
    const halos=[]
    let playerGrip,partnerGrip
    if (!room) {
    gl.uniformMatrix4fv(su.model,false,matrix(ferry[0],ferry[1]+heave,ferry[2],0,pitch,roll))
    deck.draw()
    gl.uniformMatrix4fv(su.model,false,matrix(1.76,.553,7.81,0,0,Math.atan2(port,1.44)))
    bridge.draw()
    gl.uniformMatrix4fv(su.model,false,matrix(4.67,.751,12.19,Math.PI/2,0,Math.atan2(aft-.194,1.03)))
    stern.draw()
    if (state.night) for (const [i,box] of panels.entries()) {
      const {x,z,side}=box, y=ground(x,z)+.83
      if (!camera.visible([x,y,z],[1.3,2,1.3])) continue
      const tripped=state.night.fault===i
      drawGear('panel',matrix(x,y,z,side>0?0:Math.PI))
      drawGear(tripped?'alarm':'safe',matrix(x,y+.775,z))
      halos.push(x,y+.78,z,tripped?3.21+.53*sin(time*5.6):-.69)
    }
    // Cabinet, crank, cargo and the visible result of each paired job.
    const store=works[0].store
    drawGear('stool',matrix(store[0],0,store[1]))
    for (const [i,site] of works.entries()) {
      if(extension)break
      const {x:sx,z:sz,store:[px,pz,h]}=site
      const sy=ground(sx,sz)
      const mate=crew[i], status=state.crew[i]
      if (!status.prepared && !status.cargo) {
        drawGear('kit'+i,matrix(px,ground(px,pz)+h+[.215,.173,.181][i],pz))
      }
      if (site.id==='flag') {
        signalBoat(drawGear,frame=>{
          gl.uniformMatrix4fv(su.model,false,frame)
          small.draw()
        },crew,otherTow?partner:player,towing,status.prepared,time,halos)
        continue
      }
      const {roll,grip}=crank(mate.progress)
      if (state.joined===site.id && state.inPosition) playerGrip=grip
      if (peer?.job===site.id && peer.inPosition) partnerGrip=grip
      if (!camera.visible([sx,sy+2,sz],[2,3,1])) continue
      drawGear('job'+i,matrix(sx,sy,sz))
      for (const s of [-1,1]) drawGear('wheel',matrix(sx+.61*s,sy+1.19,sz+.44,0,0,roll))
      if (status.prepared) {
        drawGear('kit'+i,matrix(sx,sy+1.17,sz))
        drawGear(status.progress===1?'on':'ready',matrix(sx,sy+.84,sz+.347))
      }
      if (i===1 && mate.progress>0) {
        for (let j=0;j<5;j++) {
          if (j>status.progress*4) break
          const x=sx+.877*(j*.5-1), y=sy+2.07-.29*j*(4-j)/4
          drawGear('spark',matrix(x,y,sz-.25))
          halos.push(x,y,sz-.25,-(.56+.1*cos(time*4-j)))
        }
        if (status.progress===1) for (const s of [-1,1]) {
          const x=sx+.877*s, y=sy+2.8-.39*s
          drawGear('spark',matrix(x,y,sz-.25))
          halos.push(x,y,sz-.25,-1.23)
        }
      }
    }
    if (crew[0].progress>.001) drawGear('gate',matrix(0,.04+.85*crew[0].progress,0))
    if (state.crew[1].progress===1) {
      for (const bx of [-6.25,-3.3,-.24,2.38]) drawGear('bulb',matrix(bx,.135,2.15))
      for (const bz of [-2.3,-3.95,-5.58,-7.42,-9.6,-11.72]) drawGear('bulb',matrix(4.79,high+.11,bz))
    }
    for (const b of lights) {
      if(state.level>0&&b[0]<7.5)continue
      // Only real lamp positions get glow sprites. The remaining lights
      // approximate warm spill from the doors, shop fronts and wood stove.
      if ((b[3]===1.28 || b[3]===1.95 || b[3]===2.38 || b[3]===2.21) &&
          camera.visible(b,[1,1,1])) halos.push(b[0],b[1],b[2],1.21)
    }
    for (const b of boats) {
      if(extension&&b.z>20)continue
      if (!camera.visible([b.x,1,b.z],[4,4,4])) continue
      const t=time*1.76+b.x
      const dy=-.512+.097*sin(t)
      gl.uniformMatrix4fv(su.model,false,matrix(b.x,dy,b.z,b.yaw,.054*sin(1.48*t),.032*cos(t)))
      ;(b.large ? large : small).draw()
      if (b.large) halos.push(b.x+.6,dy+1.95,b.z+.876,.84)
    }
    }
    const dir=unit(sub(beam,light)), yaw=Math.atan2(dir[0],dir[2])
    if (!room) {
      gl.uniformMatrix4fv(su.model,false,matrix(...light,yaw,-Math.asin(dir[1])))
      lamp.draw()
    }
    extension?.draw({drawGear,matrix,halos,time,dt,player,partners,crew,state,camera})
    for (const [i,b] of crew.entries()) {
      if(state.crew[i].hidden)continue
      const feet=[b.x,b.y,b.z]
      b.visible=camera.visible([b.x,b.y+.94,b.z],[.68,1.1,.68])
      if (!b.visible) continue
      b.label=b.visible && (reveal || !camera.obstructed([10.67,2.95,0],[3.32,2.15,3.54],feet,.05)) &&
        !camera.obstructed([11.8,6.1,-19.2],[1.5,4.2,1.5],feet,0)
      const turning=b.activity==='turn' || (i!==2 && b.activity==='ready' && state.joined===works[i].id)
      const working=['load','fit','service','check','lash','recover'].includes(b.activity)
      body(extension?.outfits[state.crew[i].id]??i+3,b.x,b.y,b.z,{...b,motion:state.crew[i],time:time+i*.55,working,towing:towing && i===2,carrying:!!b.cargo,
        grip:turning ? crank(b.progress).grip : undefined,brace:state.crew[i].stunned||b.activity==='brace'||b.activity==='recover'})
    }
    for (const peer of peers) {
      const b=extension?partners[peer.id]:partner, feet=[b.x,b.y,b.z]
      b.visible=camera.visible([b.x,b.y+.94,b.z],[.68,1.1,.68])
      b.label=b.visible && (reveal || !camera.obstructed([10.67,2.95,0],[3.32,2.15,3.54],feet,.05))
      if (b.visible) body(extension?.outfits[peer.id]??(state.host?6:1),b.x,b.y,b.z,{...b,motion:peer,time,area:peer.area,towing:towing && otherTow,
        grip:partnerGrip,working:peer.fixing,carrying:peer.carrying,brace:peer.stunned})
    }
    body(extension?.outfits[state.id]??(state.host===false?6:1),x,y,z,{...player,motion:state,time,area:state.area,towing:towing && atBoat,grip:playerGrip,working:state.fixing,carrying:state.carrying,brace:state.stunned ||
      (state.exposed && state.phase==='playing' && wave>.58 && player.speed<.06)})
    if(!extension)body(2,6.01,high+.022,-.65,{yaw:-Math.PI*.5+Math.atan2(dir[2],-dir[0])*.29,
      keeper:true,time,carrying:true,brace:false})
    if (!extension && !state.carrying && !peer?.carrying) {
      const l=matrix(...lens)
      for (let i=0;i<12;i++) l[i]*=.0114
      gl.uniform1i(su.actor,1)
      gl.uniformMatrix4fv(su.model,false,l)
      lensGPU.draw()
    }
    if (!room || state.zone==='ship') {
      use(water)
      gl.uniform1f(water.u.voyage,room?1+player.boat.engine:0)
      gl.uniform1f(water.u.astern,room?player.boat.distance:0)
      drawSea()
    }
    gl.enable(gl.BLEND)
    gl.depthMask(false)
    gl.blendFunc(gl.ONE,gl.ONE)
    use(glow)
    if(!extension)halos.push(...lens,1.2)
    if (!outage) halos.push(...add(light,scale(dir,.612)),1.28)
    if (state.destination) {
      const [px,pz]=state.destination
      halos.push(px,(room?.38:ground(px,pz))+.083,pz,.74)
    }
    drawGlow(new Float32Array(halos))
    if (!state.indoors) {
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
      use(spray)
      gl.uniform1f(spray.u.heightPixels,canvas.height)
      drawSpray(time,animate?dt:0,player,bodies,state.zone)
      use(rain)
      drawRain()
    }
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    gl.disable(gl.DEPTH_TEST)
    target.resolve()
    const projected=movingShadows(x,z)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.bindVertexArray(null)
    use(post)
    gl.uniformMatrix4fv(post.u.projected,false,projected)
    if(extension) {
      gl.uniform1f(post.u.indoor,room&&state.zone!=='ship'?1:0)
      const fire=state.effects.find(e=>e.kind==='fire')
      const flash=state.effects.find(e=>e.kind==='thunder')
      gl.uniform4f(post.u.storm,state.visibility,room||!state.level?0:.91,
        Math.max(state.pain/480,state.health<26?.29:0),flash?Math.exp(-flash.age/188):0)
      gl.uniform3fv(post.u.flare,fire?[fire.pos[0],(room?.38:ground(...fire.pos))+.56,fire.pos[1]]:[90,90,90])
    }
    gl.uniform2f(post.u.pixel,1/canvas.width,1/canvas.height)
    gl.uniform2f(post.u.field,1/camera.fx,1/camera.fy)
    gl.uniform2f(post.u.clip,camera.near,camera.far)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
  return {camera,paint,crew,partner,partners,player}
}
