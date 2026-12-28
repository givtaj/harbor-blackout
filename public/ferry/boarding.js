// The link fragment is never part of a GET, referrer or asset address.
// This step unlocks the game files only. It never claims a place in a room.
const message=document.getElementById('status')
const retry=document.getElementById('retry')
// Opening a replacement link in this tab may change only the fragment.
window.addEventListener('hashchange',()=>location.reload())
const join=location.hash.slice(1)
async function enter() {
  retry.hidden=true
  message.textContent='Checking your invitation…'
  try {
    const res=await fetch('/api/boarding',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({join}),signal:AbortSignal.timeout(10000)})
    if(res.ok) {
      sessionStorage.setItem('bruma.boarding',join)
      location.replace('/ferry')
      return
    }
    message.textContent=res.status===429?'Too many attempts. Try again in one minute.':
      res.status===404?'This link has expired, the crew is full or the ferry has already left. Ask the host for the next invitation.':
      'The host is unreachable. Check that the host is still playing.'
  }catch{
    message.textContent='Could not open this invitation. Check your connection and allow site storage, then try again.'
  }
  retry.hidden=false
}
retry.onclick=enter
if(/^[A-Za-z0-9_-]{24}$/.test(join))enter()
else if(location.pathname==='/ferry')message.textContent='Open the full invitation in your browser and allow cookies for this game.'
