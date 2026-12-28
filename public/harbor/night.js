import { panels, works } from './terrain.js'
import { paintCode } from './invite.js'

const el=id=>document.getElementById(id)
const text=(node,value)=>{ if (node.textContent!==value) node.textContent=value }
const arrival=el('arrival'), ledger=el('ledger'), form=el('enlist')
const clock=sec=>Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
const local=['127.0.0.1','localhost'].includes(location.hostname)
const colors=['#86f3d9','#9dcaff','#ffabc6']
const deckhand=id=>works.find(w=>w.id===id)?.mate
const share=el('invitation'), copy=el('copyInvite'), url=el('roomURL')
const error=el('entryError'), nick=el('nickname')

export function nightUI(queue,clearInput,fresh,selectInvite) {
  document.body.classList.add('night')
  document.title='Night watch · Puerto Bruma'
  const code=location.hash.slice(1).toUpperCase()
  const joining=!local || !!code
  let opening=joining,joinBody=null,state=null,selected=null,logSize=-1,link='',savedName=''
  const report=msg=>{text(error,msg);error.hidden=!msg}
  el('backHome').hidden=!local
  el('nightHelp').hidden=false
  el('nightHelp').textContent='Finish any two jobs. A traitor can cut the power. Press X or tap the red marker, then hold E to repair. Use L to compare clues. G passes the lens to a nearby teammate.'
  el('instructions').querySelector('.tip').textContent='Tap a name to help. Tap your teammate to meet them. The book opens clues and the invite.'
  function showJoin(message='') {
    document.body.classList.add('boarding')
    opening=true
    form.hidden=false
    el('berths').hidden=true
    el('boot').hidden=true
    el('watchTitle').textContent='Join the watch'
    report(message)
    if (!arrival.open) arrival.showModal()
  }
  function enlist() {
    const join=form.elements.code.value.trim().toUpperCase()
    if (!/^[A-HJ-NP-Z2-9]{7}$/.test(join)) return report('Enter the seven characters on the host’s screen.')
    report('')
    if (location.hash!=='#'+join) history.replaceState(null,'','#'+join)
    selectInvite(join)
    joinBody={join,name:form.elements.name.value.trim()}
    opening=false
    form.querySelector('button').disabled=true
    form.querySelector('button').textContent='Joining…'
  }
  if (joining) {
    if (code!=='JOIN') form.elements.code.value=code
    if (!fresh && code.length===7) enlist()
    else showJoin()
  }
  form.onsubmit=e=>{e.preventDefault();enlist()}
  arrival.oncancel=e=>e.preventDefault()
  // A URL containing only a new fragment normally keeps the old JS alive.
  window.addEventListener('hashchange',()=>location.reload())
  nick.onchange=()=>{
    if (nick.value.trim() && nick.value!==state?.name) queue({type:'name',name:nick.value})
    else nick.value=state?.name??''
  }
  el('startWatch').onclick=()=>{
    if (!nick.value.trim()) nick.value=state.name
    if (nick.value.trim()!==state.name) {
      // Save must succeed before starting a watch.
      el('startWatch').dataset.pending='true'
      return
    }
    queue('start')
  }
  copy.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(link)
      text(copy,'Link copied')
    } catch {
      url.value=link
      url.select()
      text(copy,'Select and copy the link')
    }
  }
  url.onfocus=()=>url.select()
  el('renew').onclick=()=>queue('invite')
  el('book').onclick=openBook
  el('backToWatch').onclick=()=>ledger.close()
  el('companion').onclick=()=>{clearInput();queue('meet')}
  el('outage').onclick=()=>{clearInput();queue('repair')}
  el('pass').onclick=()=>queue('pass')
  function openBook() {
    if (!state || !['roam','playing'].includes(state.phase)) return
    clearInput()
    queue('idle')
    selected=state.night.votes[state.host?0:1]??null
    logSize=-1
    ledger.showModal()
    renderLog(state)
  }
  function invitation(next) {
    const dock=next.phase==='waiting'?el('shareDock'):el('shareLog')
    const renew=el('renew')
    if (share.parentElement!==dock) dock.append(share,renew)
    renew.hidden=!next.host || !next.partner || next.partner.online
    share.hidden=!next.invite
    if (!next.invite) return
    const {base,code}=next.invite, dest=base+'#'+code
    if (link===dest) return
    link=dest
    const loopback=base.includes('127.0.0.1:') || base.includes('localhost:')
    text(el('inviteTitle'),loopback?'Second browser':'Invite a teammate')
    text(el('inviteNote'),loopback?'Open the invite in another tab on this computer.':'Scan on the same Wi-Fi or use the code and address below.')
    el('qr').hidden=loopback
    if (!loopback) paintCode(el('qr'),link)
    text(el('roomKey'),code)
    url.value=base
    text(copy,'Copy invite link')
  }
  const names=works.map((site,i)=>{
    const button=document.createElement('button')
    const dot=document.createElement('b')
    dot.style.backgroundColor=colors[i]
    button.append(dot,document.createTextNode(site.mate))
    button.onclick=()=>{selected=site.id;renderLog(state)}
    el('suspects').append(button)
    return button
  })
  el('vote').onclick=()=>{
    if (selected) queue({type:'vote',job:selected})
  }
  function renderLog(next) {
    const n=next.night
    const entries=el('incidents')
    text(el('logClock'),next.restored?'Beacon lit':clock(Math.ceil(next.remaining/1000))+' left')
    text(el('caseTip'),n.barred?deckhand(n.barred)+' has no panel access. The traitor is revealed at the end.':
      'Guard a box up close to prevent tampering. Hold E to reset a cut fuse. Each trace matches two tool kits.')
    if (logSize!==n.log.length) {
      logSize=n.log.length
      entries.replaceChildren()
      for (const e of n.log) {
        const row=document.createElement('li'), stamp=document.createElement('time')
        stamp.textContent=clock(e.at)
        row.className=e.type
        const msg=e.type==='cut'?panels[e.box].name+' · Power cut, −8s':
          e.type==='repair'?e.mark+' · '+e.suspects.join(' or '):e.name+' · Access revoked'
        row.append(stamp,document.createTextNode(msg))
        entries.append(row)
      }
      entries.scrollTop=entries.scrollHeight
    }
    const mine=n.votes[next.host?0:1], theirs=n.votes[next.host?1:0]
    const paired=next.partner?.online
    el('ballot').hidden=next.restored || n.barred!==null || !n.log.some(e=>e.type==='repair')
    const msg=paired?'Agree on one name. You can change your vote until both match.':'One choice for the whole watch. Compare traces before deciding.'
    text(el('choice'),msg+(mine?' You chose '+deckhand(mine)+'.':'')+(paired && theirs?' Teammate chose '+deckhand(theirs)+'.':''))
    names.forEach((b,i)=>b.setAttribute('aria-pressed',String(works[i].id===selected)))
    el('vote').hidden=!selected
    text(el('vote'),selected===mine?'Withdraw vote':(paired?'Vote for ':'Revoke access for ')+deckhand(selected))
    el('book').querySelector('span').hidden=true
  }
  function update(next) {
    document.body.classList.remove('boarding')
    const old=state
    state=next
    const n=next.night, waiting=next.phase==='waiting'
    const finished=next.phase==='won'||next.phase==='lost'
    const playing=next.phase==='roam'||next.phase==='playing'
    if (old?.night.round!==n.round) {
      logSize=-1
      selected=null
      el('book').querySelector('span').hidden=true
    }
    if (!playing && ledger.open) ledger.close()
    invitation(next)
    if (waiting) {
      form.hidden=true
      el('berths').hidden=false
      el('watchTitle').textContent='Night watch'
      if (!arrival.open) arrival.showModal()
      const partner=next.partner
      nick.closest('.seats').classList.toggle('guest',!next.host)
      if (savedName!==next.name || !old || old.phase!=='waiting') {
        nick.value=savedName=next.name
        report('')
      }
      text(el('roommate'),partner?(partner.online?partner.name:'Disconnected'):'Open seat')
      el('startWatch').hidden=!next.host
      el('waiting').hidden=next.host
      el('localJoin').hidden=!next.host || !local || !!partner
      if (el('startWatch').dataset.pending && nick.value.trim()===next.name) {
        delete el('startWatch').dataset.pending
        queue('start')
      }
    } else if (arrival.open) arrival.close()
    document.querySelector('header').hidden=waiting || finished
    el('book').hidden=!playing
    if (ledger.open) renderLog(next)
    else if (old && n.log.length>old.night.log.length) el('book').querySelector('span').hidden=false
    const mate=el('companion')
    mate.hidden=!playing || !next.partner
    if (next.partner) {
      mate.disabled=!next.partner.online
      text(mate.querySelector('b'),next.partner.name)
      text(mate.querySelector('span'),!next.partner.online?'Away':next.partner.carrying?'Has lens':next.partner.area)
      mate.style.setProperty('--coat',next.host?'#dbb8ff':'#ffce74')
      mate.title=next.partner.online?'Meet '+next.partner.name:'Teammate disconnected'
    }
    const outage=el('outage')
    outage.hidden=!playing || n.fault===null
    if (!outage.hidden) {
      text(outage.querySelector('span'),'Power cut · '+panels[n.fault].name)
      outage.title='Go to the damaged fuse [X]'
    }
    el('pass').hidden=!next.canPass
    if (finished) {
      el('description').textContent=next.phase==='won'?
        'The trawler is safe. You had '+Math.ceil(next.remaining/1000)+' seconds left.':
        'The storm closed the harbor before you could relight the beacon.'
      const result=n.barred? (deckhand(n.barred)===n.reveal?'You barred the right person.':'You barred '+deckhand(n.barred)+'.'):''
      el('reveal').hidden=false
      text(el('reveal'),n.reveal+' was the traitor. '+n.cuts+' power '+(n.cuts===1?'cut.':'cuts.')+(result?' '+result:''))
      el('eyebrow').textContent=next.phase==='won'?'Crew wins':'Traitor wins'
      el('resume').hidden=!next.host || next.phase==='lost'
      if (!next.host) el('description').textContent+=' Waiting for the host.'
    } else el('reveal').hidden=true
    el('restart').hidden=!next.host
    if (next.host) text(el('restart'),finished?'New watch':'Restart watch')
  }
  function failed(status,message) {
    if (status===429 && !joinBody) return false
    if (joining && (joinBody || status===401)) {
      joinBody=null
      form.querySelector('button').disabled=false
      text(form.querySelector('button'),'Join watch')
      showJoin(message)
      return true
    }
    if (status===400 && arrival.open) {
      delete el('startWatch').dataset.pending
      report(message)
      return true
    }
    return false
  }
  function draw(scene) {
    const b=state?.partner
    if (b?.online) {
      const cam=scene.camera
      const dx=b.x-state.x,dz=b.z-state.z
      el('companion').querySelector('svg').style.transform='rotate('+Math.atan2(dx*cam.right[0]+dz*cam.right[2],-dx*cam.back[0]-dz*cam.back[2])+'rad)'
    }
  }
  return {update,openBook,failed,draw,get joining(){return opening},get first(){return joinBody??{}},
    connected(){joinBody=null},get modal(){return arrival.open||ledger.open}}
}
