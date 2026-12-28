// Generate invitations entirely on this device. Both sizes use level L,
// byte mode and mask 0. Version 5 fits the longer HTTPS guest link.
export function invitation(text,wide=false) {
  const size=wide?37:29,capacity=wide?108:55,checks=wide?26:15
  const bytes=new TextEncoder().encode(text)
  if (bytes.length>capacity-2) throw new RangeError('Invite too long')
  const data=[64|(bytes.length>>4)]
  let carry=bytes.length<<4
  for (const byte of bytes) {
    data.push((carry&255)|(byte>>4))
    carry=byte<<4
  }
  data.push(carry&255)
  for (let i=0;data.length<capacity;i++) data.push(i%2?17:236)

  // Each size uses one block of data followed by Reed–Solomon check bytes.
  function mul(a,b) {
    let v=0
    for (;b;b>>=1) {
      if (b&1) v^=a
      a=(a<<1)^((a&128)?0x11d:0)
    }
    return v
  }
  let poly=[1], alpha=1
  for (let n=0;n<checks;n++) {
    const next=[...poly,0]
    for (let i=0;i<poly.length;i++) next[i+1]^=mul(poly[i],alpha)
    poly=next
    alpha=mul(alpha,2)
  }
  const check=Array(checks).fill(0)
  for (const byte of data) {
    const lead=check.shift()^byte
    check.push(0)
    for (let j=0;j<checks;j++) check[j]^=mul(poly[j+1],lead)
  }
  data.push(...check)

  const grid=Array.from({length:size},()=>Array(size).fill(null))
  function square(cx,cy,r) {
    for (let i=-r;i<=r;i++) for (let j=-r;j<=r;j++) {
      const row=grid[cy+i], x=cx+j, d=Math.max(Math.abs(i),Math.abs(j))
      if (row && x>=0 && x<size) row[x]=d===r-1 || d<=r-3 || !d
    }
  }
  for (let i=0;i<size;i++) grid[i][6]=grid[6][i]=!(i%2)
  square(3,3,4)
  square(size-4,3,4)
  square(3,size-4,4)
  // 5x5 alignment pattern
  const center=size-7
  for (let x=-2;x<=2;x++) for (let y=-2;y<=2;y++) grid[center+y][center+x]=Math.max(Math.abs(x),Math.abs(y))!==1
  for (let i=0;i<15;i++) {
    const bit=!!(0x77c4>>i&1)
    if (i<8) grid[i<6?i:i+1][8]=bit
    else grid[8][i===8?7:14-i]=bit
    if (i<8) grid[8][size-1-i]=bit
    else grid[size-15+i][8]=bit
  }
  grid[size-8][8]=true
  let k=0,up=true
  for (let right=size-1;right>0;right-=2) {
    if (right===6) right--
    for (let row=0;row<size;row++) for (let dx=0;dx<2;dx++) {
      const y=up?size-1-row:row, x=right-dx
      if (grid[y][x]!==null) continue
      const bit=data[k>>3]>>(7-(k%8))&1
      grid[y][x]=Boolean(bit^Number((x+y)%2===0))
      k++
    }
    up=!up
  }
  return grid
}

export function paintCode(canvas,link) {
  const modules=invitation(link,link.length>53)
  const ctx=canvas.getContext('2d')
  canvas.width=canvas.height=(modules.length+8)*8
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='#071726'
  modules.forEach((row,y)=>row.forEach((cell,x)=>{
    if (cell) ctx.fillRect((4+x)*8,(4+y)*8,8,8)
  }))
}
