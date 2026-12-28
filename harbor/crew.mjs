import { giveWay, route, stepWalker } from './navigation.mjs'
import { distance, flooded, ground, workSpot, works } from '../public/harbor/terrain.js'

// The watch checks mooring lines, lamps and stores between two-person jobs.
// Each entry is a place to stand and the direction to face while working.
// The same routes are available to the player. There are no off-map spawns.
const watches = [
  [[-6.98,-1.54,-1,-1],[-9.85,-1.99,0,-1],[5.28,-6.18,0,-1],[5.14,2.88,0,1],
    [-9.68,2.55,0,1],[-3.23,-1.06,0,-1]],
  [[9.43,-11.08,0,-1],[-9.58,-4.55,1,-1],[5.2,-4.98,0,1],
    [6.42,1.77,0,1],[-11.8,-3.33,0,-1],[6.23,-6.18,0,-1]],
  [[15.13,13,1,0],[7.83,4.04,1,0],[-8.88,2.52,0,1],[1.09,7.58,0,1],
    [4.67,7.39,0,-1],[9.94,12.53,0,-1]]
]
const spawns=[[-2.08,-.41],[-1.28,-5.61],[2.25,1.53]]
const stations=works.map(site=>workSpot(site,1))
const supplies=[[-3.23,-1.03],[5.28,-6.12],[-8.88,2.52]]
const tasks=['check','service','lash']
const workTimes=[2800,2800,7200]
export const progress=(bot,i)=>bot.work/workTimes[i]
export function towStep(actor,side,fraction,ms) {
  actor.path=[workSpot(works[2],side,fraction)]
  stepWalker(actor,ms,true)
  actor.facing=[1,0]
}

export function createCrew() {
  return works.map((site,i)=>({
    pos:[...spawns[i]],facing:[-1,0],path:[],stride:0,speed:0,
    activity:'fetch',cargo:false,leg:null,elapsed:0,round:0,wait:0,
    prepared:false,work:0,rethink:0
  }))
}

function face(bot,dx,dz) {
  const d=Math.hypot(dx,dz)
  if (d>.001) bot.facing=[dx/d,dz/d]
}
function walkTo(bot,leg,point,ms,people,rush=false) {
  if (bot.leg!==leg) {
    bot.leg=leg
    bot.elapsed=0
    bot.path=[]
    bot.retry=0
    bot.rethink=0
  }
  if (distance(bot.pos,point)<.001) return true
  if (bot.retry>0) { bot.retry-=ms; return false }
  if (!bot.path.length) bot.path=route(bot.pos,point)
  if (bot.path.length) giveWay(bot,people,ms)
  if (!bot.path.length || stepWalker(bot,ms,bot.cargo,rush)==='blocked') {
    bot.retry=240
    bot.path=[]
  }
  bot.activity=leg
  return false
}

// A deckhand at the runner's shoulder can help recover a dropped lens. Stay
// behind a moving runner and hold position when the runner changes direction.
// Replan only when the old destination no longer serves the new position.
function lookOut(bot,runner,lens,ms,people) {
  const target=lens || runner
  const gap=distance(target,bot.pos)
  const close=gap<(lens ? .98 : 1.46) && Math.abs(ground(...bot.pos)-ground(...target))<.32
  if (!close) {
    const dest=bot.path.at(-1)
    if (dest && distance(dest,target)>.87 && bot.leg==='escort') bot.path=[]
    walkTo(bot,'escort',target,ms,people,gap>3.4)
    bot.elapsed=0
    return false
  }
  if (bot.leg!=='escort') bot.elapsed=0
  bot.leg='escort'
  bot.path=[]
  face(bot,target[0]-bot.pos[0],target[1]-bot.pos[1])
  bot.activity=lens?'recover':'guard'
  if (lens && distance(lens,runner)<1.27 && distance(bot.pos,runner)<1.65) bot.elapsed+=ms
  else bot.elapsed=0
  return bot.elapsed>=1250
}

// Decide from the public job, weather, the runner's position and equipment
// and this deckhand's own progress. A whistle for Mara is independent.
export function stepCrew(crew,ms,{operators,storm,breaker,runner,runners,lens,inspection,checked}) {
  let recovered=false
  const people=[...runners,...crew.map(b=>b.pos)]
  for (const [i,bot] of crew.entries()) {
    bot.speed=0
    // Stop before a breaker even when the path would enter the low road
    // on this step. The bots don't get to move invulnerably through it.
    if (breaker && (flooded(...bot.pos) || (bot.pos[0]>-6.85 && bot.pos[0]<2.95 && Math.abs(bot.pos[1])<2.5))) {
      bot.activity='brace'
      continue
    }
    const called=!!operators[i]
    const check=bot.prepared && !called && bot.wait<=0 && inspection?.(i)
    if (!bot.prepared) {
      const carrying=bot.cargo
      const dest=carrying ? stations[i] : supplies[i]
      if (!walkTo(bot,carrying?'deliver':'fetch',dest,ms,people,called)) continue
      face(bot,0,i===2 ? 1 : -1)
      bot.activity=carrying?'fit':'load'
      bot.elapsed+=ms
      if (bot.elapsed>=(carrying?1150:850)) {
        bot.prepared=carrying
        bot.cargo=!carrying
        bot.wait=4400
        bot.elapsed=0
        bot.activity=carrying?'ready':'deliver'
      }
    } else if (check && !(storm && i===0 && lens)) {
      if (!walkTo(bot,'inspect'+check.box,check.point,ms,people)) {
        bot.activity='patrol'
        continue
      }
      face(bot,0,check.face)
      bot.activity='service'
      bot.elapsed+=ms
      if (bot.elapsed>=1900) {
        checked(i)
        bot.leg=null
        bot.elapsed=0
      }
    } else if (storm && i===0) {
      bot.wait=0
      if (lookOut(bot,runner,lens,ms,people)) {
        recovered=true
        bot.elapsed=0
      }
    } else if (progress(bot,i)===1 && bot.wait>0) {
      bot.wait-=ms
      bot.activity='done'
      face(bot,runner[0]-bot.pos[0],runner[1]-bot.pos[1])
    } else if (called || bot.wait>0) {
      const towing=works[i].id==='flag'
      const station=towing?workSpot(works[i],1,progress(bot,i)):stations[i]
      if (!walkTo(bot,'return',station,ms,people,called)) continue
      face(bot,towing?1:0,towing?0:-1)
      bot.wait=called ? 2700 : bot.wait-ms
      bot.activity='ready'
      if (operators[i]?.turning) {
        bot.activity=towing?'haul':'turn'
        bot.work=Math.min(workTimes[i],bot.work+ms)
        if (towing) towStep(bot,1,progress(bot,i),ms)
        if (progress(bot,i)===1) bot.wait=1450
      }
    } else {
      const [x,z,dx,dz]=watches[i][bot.round]
      if (!walkTo(bot,'patrol',[x,z],ms,people)) continue
      face(bot,dx,dz)
      bot.activity=tasks[i]
      bot.elapsed+=ms
      if (bot.elapsed>=1650+270*i) {
        bot.elapsed=0
        bot.round=(bot.round+1)%watches[i].length
      }
    }
  }
  return recovered
}

export function crewView(crew) {
  return crew.map(({pos,facing,stride,speed,activity,cargo,prepared,work},i)=>({
    job:works[i].id,name:works[i].mate,x:pos[0],y:ground(...pos),z:pos[1],dx:facing[0],dz:facing[1],
    speed,stride,activity,cargo:cargo ? works[i].part : null,prepared,progress:work/workTimes[i]
  }))
}
