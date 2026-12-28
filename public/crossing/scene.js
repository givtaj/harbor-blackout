import { createRunner, drawLens } from './runner.js'
import { createWeather } from './weather.js'

const W = 1672, H = 941
const clamp = (x,lo=0,hi=1) => Math.max(lo,Math.min(x,hi))
const ease = (rate,dt) => 1-Math.exp(-rate*dt)
const tau = Math.PI*2

function glow(ctx,x,y,w,h,color,angle=0) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.scale(w,h)
  const g = ctx.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color)
  g.addColorStop(1,'transparent')
  ctx.fillStyle = g
  ctx.fillRect(-1,-1,2,2)
  ctx.restore()
}

// A focused pool on the paving, with a much fainter cone of rain-lit air.
// The aperture is fixed to the painted keeper's hand-cranked lamp.
function searchlight(ctx, x,y,t,tracking) {
  const sx=1321, sy=175
  const length = Math.hypot(x-sx,y-sy)
  const angle = Math.atan2(y-sy,x-sx)
  const radius = clamp(length*.16,60,158)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  glow(ctx,x,y,radius*1.96,radius*.81,tracking?'#ffcd79cf':'#ffc675aa',-.25)
  glow(ctx,x,y,radius*1.31,radius*.53,'#ffdea696',-.25)
  ctx.translate(sx,sy)
  ctx.rotate(angle)
  // Layering very faint laminae keeps the edge soft at both ends.
  for (let i=0;i<12;i++) {
    const spread = radius*(.36+i*.05)
    const aperture = 9+i*.6
    const end = length*(.96+i*.012)
    const light=ctx.createLinearGradient(0,0,end,0)
    light.addColorStop(0,'#ffcd7d26')
    light.addColorStop(.24,'#ffc47112')
    light.addColorStop(.78,'#ffd9a008')
    light.addColorStop(1,'#ffda9800')
    ctx.fillStyle=light
    ctx.beginPath()
    ctx.moveTo(0,-aperture)
    ctx.lineTo(end,-spread)
    ctx.lineTo(end,spread)
    ctx.lineTo(0,aperture)
    ctx.fill()
  }
  ctx.fillStyle='#ffedbd'
  for(let i=0; i<92; i++) {
    const fraction=(i*.382+t*.018)%1
    const k=Math.sin(i*68+t*2.7)
    ctx.globalAlpha=(1-fraction)*.53
    ctx.fillRect(fraction*length,k*(9+radius*.65*fraction),2.6,.95)
  }
  ctx.globalAlpha=1
  glow(ctx,0,0,68,52,'#ffbc52bd')
  glow(ctx,0,0,31,34,'#fffada')
  ctx.restore()
}

function litWindow(ctx,t,weather,win) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(646,0,420,252)
  ctx.clip()
  weather.rain(ctx,t,0)
  if(win) {
    ctx.globalCompositeOperation = 'screen'
    const x = 850 + Math.sin(t*1.9)*190
    glow(ctx,x,123,128,265,'#fff0a5b8')
  }
  ctx.restore()
  ctx.save()
  ctx.globalCompositeOperation='screen'
  ctx.globalAlpha=.83+.08*Math.sin(4.5*t)+.06*Math.sin(11.9*t)
  glow(ctx,344,303,140,183,'#ff850180')
  glow(ctx,474,434,280,107,'#ff900035',-.34)
  for(const [x,y] of [[581,130],[1132,130],[1354,250]]) glow(ctx,x,y,83,104,'#ff9b1640')
  ctx.restore()
  if(win) {
    drawLens(ctx,854,157,150)
    ctx.save()
    ctx.globalCompositeOperation='screen'
    glow(ctx,854,157,301,292,'#ffbc39a0')
    glow(ctx,854,157,580,59,'#ffeba0b0')
    glow(ctx,854,157,89,80,'#ffffed')
    ctx.restore()
  }
}

async function painting(file) {
  const img = new Image()
  img.src = '/crossing/'+file+'.png'
  await img.decode()
  return img
}

export async function makeScene(canvas) {
  const [outside,interior] = await Promise.all(['quay','workshop'].map(painting))
  const ctx=canvas.getContext('2d',{alpha:false})
  const drawRunner = createRunner()
  const weather = createWeather()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let actor, last, lastRoom, beam, clock=0, fade=0, zoom=1, tx=0, ty=0
  let width, height, dpr, scale
  function resize() {
    width=canvas.clientWidth
    height=canvas.clientHeight
    dpr=Math.min(devicePixelRatio,2,Math.sqrt(3_100_000/(width*height)))
    canvas.width=Math.round(width*dpr)
    canvas.height=Math.round(height*dpr)
  }
  resize()
  window.addEventListener('resize',resize)

  function paint(s,now) {
    const dt=last ? clamp((now-last)/1000,0,.08) : 0
    last=now
    const paused=s.phase==='paused'
    const moved=s.phase!=='ready'
    const cut=!actor || s.indoors!==lastRoom || (!moved && Math.abs(actor.x-s.x)>1)
    if (!paused) clock+=dt
    if (cut) {
      fade=actor && !reduced ? 1 : 0
      actor={x:s.x,y:s.y,phase:s.stride,speed:0,angle:Math.atan2(s.dy,s.dx)}
      beam=[...s.beam]
      lastRoom=s.indoors
      zoom=1
    }
    const a=actor
    const follow=ease(39,dt)
    a.x+=(s.x-a.x)*follow
    a.y+=(s.y-a.y)*follow
    a.phase+=(s.stride-a.phase)*follow
    a.speed+=(s.speed-a.speed)*ease(19,dt)
    const da=Math.atan2(s.dy,s.dx)-a.angle
    a.angle+=Math.atan2(Math.sin(da),Math.cos(da))*ease(24,dt)
    for (let i=0;i<2;i++) beam[i]+=(s.beam[i]-beam[i])*ease(20,dt)
    const size = s.indoors ? 225+a.y*.142 : Math.min(a.y*.94,77+a.y*.223)
    const runner = {
      x:a.x,y:a.y,height:size,dx:Math.cos(a.angle),dy:Math.sin(a.angle),
      phase:a.phase,speed:a.speed,time:clock,carrying:s.carrying,
      lit:s.lit || s.indoors ? 1 : .65,
      brace:s.stunned || (!s.speed && s.exposed && s.wave>.55)
    }
    // A wide establishing view tightens as the player sets off. On portrait
    // screens the camera tracks horizontally and the objective stays in reach.
    const desired = moved && !reduced ? (s.indoors ? 1.13 : s.carrying ? 1.075 : 1.18) : 1
    zoom+=(desired-zoom)*ease(3,dt)
    scale = Math.max(width/W,height/H)*zoom
    const lookAhead=s.carrying && !s.indoors ? Math.min(width*.12,152) : 0
    const left=clamp(width*.5-lookAhead-a.x*scale,width-W*scale,0)
    const top=clamp(height*.54-(a.y-size*.5)*scale,height-H*scale,0)
    const pan = cut || reduced ? 1 : ease(7,dt)
    tx=clamp(tx+(left-tx)*pan,width-W*scale,0)
    ty=clamp(ty+(top-ty)*pan,height-H*scale,0)
    ctx.setTransform(scale*dpr,0,0,scale*dpr,tx*dpr,ty*dpr)
    ctx.drawImage(s.indoors ? interior : outside,0,0,W,H)
    const t=clock*(reduced ? .36 : 1)
    if (s.indoors) {
      litWindow(ctx,t,weather,s.phase==='won')
    } else {
      weather.water(ctx,t,s.wave)
      searchlight(ctx,beam[0],beam[1],t,s.tracking)
      if (s.lens) {
        const [x,y]=s.lens
        const h=(77+y*.223)*.435
        glow(ctx,x,y,h*.66,h*.20,'#140f0bdf')
        drawLens(ctx,x,y-h*.51,h)
        ctx.save()
        ctx.globalCompositeOperation='screen'
        glow(ctx,x,y-h*.51,h*.88,h*.94,'#ffaf3f66')
        glow(ctx,x,y+9,h*.2,h*.75,'#ffac375e',.35)
        ctx.restore()
      }
    }
    if (s.destination) {
      const [x,y]=s.destination
      ctx.strokeStyle='#ffedbaab'
      ctx.lineWidth=2/scale
      ctx.beginPath()
      ctx.ellipse(x,y,22+3*Math.sin(t*5),9,0,0,tau)
      ctx.stroke()
    }
    // Local contact shadows and the longer shadow cast away from the beam.
    glow(ctx,a.x,a.y,size*.38,size*.095,'#120d0cec')
    glow(ctx,a.x-size*.14,a.y+size*.065,size*.53,size*.116,'#090d18aa',-.4)
    if (s.carrying) glow(ctx,a.x+runner.dx*size*.29,a.y-size*.026,size*.34,size*.13,'#ffab4265')
    drawRunner(ctx,runner)
    if (!s.indoors) {
      if (s.exposed) weather.splash(ctx,a.x,a.y,t,a.speed,runner)
      if (s.focused>0 || (s.event==='signal' && s.carrying)) {
        ctx.save()
        ctx.globalCompositeOperation='screen'
        const strength=s.focused || clamp(1-(75000-s.remaining-s.eventAt)/1500)
        ctx.globalAlpha=strength
        const x=a.x+runner.dx*size*.256, y=a.y-size*.70+runner.dy*size*.12
        glow(ctx,x,y,148,128,'#ffbf44bd')
        glow(ctx,x,y,380,14,'#ffeba9')
        glow(ctx,x,y,58,66,'#fffef3')
        ctx.restore()
      }
      weather.rain(ctx,t,s.wave)
    }
    if (fade>0) {
      ctx.fillStyle='rgba(6,15,20,'+fade+')'
      ctx.fillRect(0,0,W,H)
      fade=Math.max(0,fade-dt*3)
    }
  }
  return {
    paint,
    toScene:(x,y)=>[clamp((x-tx)/scale,0,W),clamp((y-ty)/scale,0,H)],
    toScreen:(x,y)=>[x*scale+tx,y*scale+ty]
  }
}
