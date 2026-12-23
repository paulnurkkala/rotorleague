// Render short, mono one-shots once per audio context. Fixed noise keeps
// the attack and peak levels consistent across repeated hits.
const tau=2*Math.PI
function noiseSource(){
  let seed=1867
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1
}
export function blast(rate){
  const samples=new Float32Array(Math.ceil(rate*1.12)),noise=noiseSource()
  let bass=0,rumble=0,air=0
  const low=1-Math.exp(-tau*155/rate),mid=1-Math.exp(-tau*980/rate)
  for(let i=0;i<samples.length;i++){
    const t=i/rate,n=noise()
    bass+=low*(n-bass)
    rumble+=low*(bass-rumble)
    air+=mid*(n-air)
    // The sharp pressure front decays into a falling kick and a noisy tail.
    const phase=tau*(48*t+4.2*(1-Math.exp(-32*t)))
    const kick=(Math.sin(phase)+.34*Math.sin(phase*2.03))*Math.exp(-8*t)
    const body=rumble*6*Math.exp(-5*t)+air*2.4*Math.exp(-12*t)
    const crack=n*(.97*Math.exp(-90*t)+.13*Math.exp(-9*t))
    samples[i]=(kick+body+crack)*Math.min(1,t*850)
  }
  // Short, scattered metallic impacts follow the low end.
  for(let j=0;j<15;j++){
    const start=Math.floor(rate*(.052+.037*j+.014*noise()))
    const pitch=1300+860*noise()
    for(let k=0;k<rate*.125;k++){
      const t=k/rate,a=tau*pitch*t
      samples[start+k]+=.15*(1-j/20)*(noise()+Math.sin(a)+.4*Math.sin(2.74*a))*Math.exp(-49*t)
    }
  }
  for(let i=0;i<samples.length;i++)samples[i]=.78*Math.tanh(samples[i])*Math.min(1,(samples.length-i)/(rate*.12))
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
