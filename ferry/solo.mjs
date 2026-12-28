import {GameError} from '../rules.mjs'
import {createFerry,ferryCommand,ferryView} from './engine.mjs'

// Each tab owns exactly one run. The worker holds the clock, role draw
// and world. Only a view of the skipper's seat crosses the message port.
export function soloSession(clock=()=>Math.floor(performance.now()),draw) {
  const game=createFerry(clock(),draw)
  let seq=0
  return body=>{
    const now=clock()
    if(!body||typeof body!=='object'||Array.isArray(body))throw new GameError('Invalid request.')
    if(Object.keys(body).length) {
      if(Object.keys(body).length!==3||!Object.hasOwn(body,'input')||body.round!==game.round||
          !Number.isSafeInteger(body.seq)||body.seq<=0||body.seq>seq+1)
        throw new GameError('Invalid solo action.')
      if(body.seq===seq+1) {
        ferryCommand(game,body.input,now)
        seq=body.seq
      }
    }
    return {...ferryView(game,now),seq}
  }
}
