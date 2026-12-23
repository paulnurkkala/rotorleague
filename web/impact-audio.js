// Render short, mono one-shots once per audio context. Fixed noise keeps
// the attack and peak levels consistent across repeated hits.
const tau=2*Math.PI
function noiseSource(){
  let seed=1867
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1
}
export function blast(rate){
  const samples=new Float32Array(Math.ceil(rate*.86)),noise=noiseSource()
  const pole=hz=>1-Math.exp(-tau*hz/rate)
  const low=pole(180),mid=pole(630),high=pole(2300),dc=pole(36)
  const delay=Math.round(.094*rate)
  let echo=0,bass=0,rumble=0,body=0,air=0,sub=0
  for(let i=0;i<samples.length;i++){
    const t=i/rate,n=noise()*Math.sqrt(rate/48000)
    air+=high*(n-air)
    body+=mid*(air-body)
    bass+=low*(body-bass)
    rumble+=low*(bass-rumble)
    sub+=dc*(rumble-sub)
    // A single pressure wave drops from 193 Hz to 45 Hz. Its second
    // harmonic keeps the thump audible on small speakers.
    const phase=tau*(45*t+3.7*(1-Math.exp(-40*t)))
    const kick=(Math.sin(phase)+.44*Math.sin(phase*2))*Math.exp(-10*t)
    // Let the high end die almost immediately, then roll off the low roar.
    const front=2.1*air*Math.exp(-50*t)+5.7*body*Math.exp(-7*t)
    const tail=(rumble-sub)*16*(1-.7*Math.exp(-24*t))*Math.exp(-4.5*t)
    // A muffled reflection off the arena gives the blast some depth.
    if(i>=delay)echo+=mid*(.55*samples[i-delay]-echo)
    const fade=Math.min(1,(samples.length-1-i)/(rate*.16))
    samples[i]=.78*Math.tanh((.95*kick+front+tail+echo)*Math.min(1,t*650))*fade
  }
  return samples
}

export function horn(rate){
  const samples=new Float32Array(Math.ceil(rate*1.8)),noise=noiseSource()
  // A short call followed by a longer chord. The bells come up to
  // pressure at slightly different speeds, then fall in pitch on release.
  for(const [start,length] of [[.045,.21],[.35,.58]]){
    for(const [pitch,delay,level] of [[195,0,.115],[246,.012,.094],[293,.021,.083]]){
      let phase=0
      const offset=Math.floor(rate*(start+delay))
      for(let k=0;k<rate*(length+.19);k++){
        const t=k/rate,release=Math.max(0,t-length)
        const attack=1-Math.exp(-80*t),env=attack*Math.exp(-26*release)
        phase+=tau*pitch/rate*(1-.072*(1-attack)-.42*release+.004*Math.sin(32*t+delay*100))
        const reed=Math.sin(phase)+.62*Math.sin(2*phase)+.46*Math.sin(3*phase)+.21*Math.sin(5*phase)
        samples[offset+k]+=level*env*(Math.tanh(1.7*reed)+.04*noise())
      }
    }
  }
  // Two quiet stadium reflections, with softened highs.
  const a=Math.round(.113*rate),b=Math.round(.177*rate)
  let echo=0
  for(let i=0;i<samples.length;i++){
    echo+=.25*(.22*(samples[i-a]||0)+.13*(samples[i-b]||0)-echo)
    samples[i]+=echo
  }
  return samples
}

export function oneShot(ctx,render){
  const samples=render(ctx.sampleRate)
  const buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate)
  buffer.copyToChannel(samples,0)
  return (level=1,balance=0,speed=1)=>{
    const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner()
    source.buffer=buffer
    source.playbackRate.value=speed
    gain.gain.value=level
    pan.pan.value=balance
    source.connect(gain).connect(pan).connect(ctx.destination)
    source.start()
  }
}
