import {GameError} from '../../rules.mjs'
import {soloSession} from '../../ferry/solo.mjs'

const play=soloSession()
self.onmessage=({data})=>{
  try {
    self.postMessage({status:200,data:play(data)})
  }catch(error) {
    if(!(error instanceof GameError))throw error
    self.postMessage({status:400,data:{error:error.message}})
  }
}
