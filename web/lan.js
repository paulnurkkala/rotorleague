import {pilot,sticks,lobbyInput} from './controls.js'
import {names} from './match.js'
import {unpack} from './snapshot.js'

const $=id=>document.getElementById(id)
const defaults=names.slice()
const bots=['FROST',...names.slice(1)]
const status=msg=>$('lanStatus').textContent=msg
const lobby=$('lobby')
export const online=document.documentElement.hasAttribute('data-playtest')
export const thrustScale=Number(document.documentElement.dataset.thrust)||1
if(online){
  $('testNote').hidden=$('devChanges').hidden=false
  $('lan').firstChild.textContent='Online lobby '
  $('lobbyTitle').firstChild.textContent='Online '
  document.querySelector('#hero .kicker').lastChild.textContent=thrustScale===1?' DEV  /  FRIENDS PLAYTEST':' DEV  /  '+thrustScale+'× THRUST TEST'
  $('thrustTest').hidden=thrustScale===1
  document.title='Rotor League · DEV'
  const code=new URLSearchParams(location.hash.slice(1)).get('invite')
  if(code){
    history.replaceState(null,'',location.pathname)
    $('inviteCode').value=code
    const timer=setInterval(()=>{
      if(!$('lan').disabled){clearInterval(timer);$('lan').click()}
    },200)
  }
  $('changeInvite').onclick=()=>{
    $('signIn').hidden=false
    $('changeInvite').hidden=true
    $('inviteCode').focus()
  }
}
export function multiplayer({audio,receive,waiting,quit}){
  let socket,me=-1,playing=false
  const send=msg=>{
    if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(msg))
  }
  let offline=false
  function checkInput(){
    const state=lobbyInput(!!socket)
    const label='Your input · '+state.source+(state.offline?' disconnected':'')
    if($('localInput').textContent!==label)$('localInput').textContent=label
    if($('inputHint').textContent!==state.hint)$('inputHint').textContent=state.hint
    $('inputCheck').classList.toggle('warning',state.warning)
    $('direct').hidden=online||!!socket
    $('inputSetup').hidden=!!socket
    $('shortcuts').hidden=!state.setup
    $('useXbox').hidden=!state.xbox
    if(me>=0&&offline!==state.offline){
      offline=state.offline
      send({type:'connection',offline})
    }
  }
  setInterval(()=>{if(lobby.open)checkInput()},250)
  $('options').addEventListener('close',()=>{if(lobby.open)checkInput()})
  function close(reason){
    const prev=socket
    socket=null
    offline=false
    prev?.close()
    me=-1
    playing=false
    names.splice(0,6,...defaults)
    $('roster').hidden=true
    $('joinForm').hidden=false
    $('join').disabled=false
    if(reason)status(reason)
    if(prev)quit()
  }
  function roster(data){
    me=data.me
    const captain=data.captain===me
    const size=data.teamSize
    const count=data.pilots.filter(Boolean).length
    $('mapPicker').hidden=!captain
    $('roomMap').value=String(data.mapId??0)
    $('mapName').textContent=$('roomMap').selectedOptions[0].text.toUpperCase()
    $('format').textContent=size+'V'+size
    $('sizePicker').hidden=!captain
    $('roomSize').value=String(size)
    $('roomSize').options[0].disabled=count>4
    data.pilots.forEach((name,i)=>names[i]=name||bots[i])
    const next=data.phase
    if(next==='lobby'){
      if(playing){
        playing=false
        waiting()
        lobby.showModal()
      }
      checkInput()
      $('joinForm').hidden=true
      $('roster').hidden=false
      $('team').textContent=me<3?'Your team · Blue':'Your team · Orange'
      $('occupied').textContent=count+' / '+(size*2)+' pilots'
      $('blue').replaceChildren()
      $('orange').replaceChildren()
      data.pilots.forEach((name,i)=>{
        if(i%3>=size)return
        const row=document.createElement('li'),badge=document.createElement('small')
        row.textContent=names[i]
        badge.textContent=!name?'BOT':(i===me?'YOU ':'')+(data.captain===i?'CAPTAIN':'')
        if(name)badge.textContent=[badge.textContent.trim(),data.sources?.[i]||'Unknown'].filter(Boolean).join('\n')
        if(i===me)row.className='self'
        if(!name)row.className='bot'
        row.append(badge)
        $(i<3?'blue':'orange').append(row)
      })
      $('kickoff').hidden=!captain
      $('kickoff').disabled=false
      status(captain?'You’re captain. Start when ready. Bots fill empty seats.':'Waiting for '+names[data.captain]+' to start the match.')
    }
  }
  $('connectHost').onsubmit=e=>{
    e.preventDefault()
    const raw=$('hostIp').value.trim()
    const match=/^(?:http:\/\/)?((?:\d{1,3}\.){3}\d{1,3})(?::(\d{1,5}))?\/?$/i.exec(raw)
    const ip=match?.[1].split('.').map(Number)
    const port=Number(match?.[2]??5177)
    if(!ip||ip.some(n=>n>255)||port<1||port>65535||
      !(ip[0]===10||ip[0]===192&&ip[1]===168||ip[0]===172&&ip[1]>=16&&ip[1]<=31))
      return status('Enter a private IPv4 address, optionally followed by a port.')
    location.assign('http://'+ip.join('.')+':'+port+'/')
  }
  $('callsign').value=localStorage.getItem('rotor-pilot-name')||''
  $('roomMap').onchange=()=>send({type:'map',mapId:Number($('roomMap').value)})
  $('roomSize').onchange=()=>send({type:'size',teamSize:Number($('roomSize').value)})
  $('lan').onclick=async()=>{
    $('mapName').textContent=$('map').selectedOptions[0].text.toUpperCase()
    $('format').textContent=$('teamSize').value+'V'+$('teamSize').value
    status('Choose a name to join. You can take a bot’s seat during a match.')
    checkInput()
    lobby.showModal()
    $('callsign').select()
    try{
      if(online)$('join').disabled=true
      const {urls,signedIn}=await (await fetch('/lan.json')).json()
      if(online){
        $('signIn').hidden=signedIn&&!$('inviteCode').value
        $('changeInvite').hidden=!$('signIn').hidden
        $('join').disabled=false
        status('Up to six pilots. Each friend needs their own invite. Gameplay stats are recorded.')
      }
      $('inviteLabel').textContent=online?'Lobby address · Codes are private':urls.length?'Invite pilots on this network':'Local only · Run npm run lan to host on your network'
      $('address').textContent=urls.includes(location.origin)?location.origin:urls[0]||location.origin
      const picker=$('networks')
      picker.hidden=urls.length<=1
      picker.replaceChildren(...urls.map(url=>new Option(url,url)))
      picker.value=$('address').textContent
      picker.onchange=()=>{$('address').textContent=picker.value}
      $('copyLink').hidden=!urls.length
    }catch{status(online?'Connection lost. Close and reopen the lobby.':'Start the latest Rotor League server with npm run lan.')}
  }
  $('copyLink').onclick=async()=>{
    const address=$('address')
    try{await navigator.clipboard.writeText(address.textContent)}
    catch{
      const selection=getSelection()
      selection.selectAllChildren(address)
      if(!document.execCommand('copy'))return
      selection.removeAllRanges()
    }
    $('copyLink').textContent='Copied'
    setTimeout(()=>$('copyLink').textContent='Copy link',1600)
  }
  $('joinForm').onsubmit=async e=>{
    e.preventDefault()
    if(socket)return
    const name=$('callsign').value.trim()
    if(!name)return status('Enter your pilot name.')
    const input=sticks()
    if(!input)return status('Connect your controller or choose keyboard in Controls before joining.')
    audio()
    $('join').disabled=true
    if(online&&!$('signIn').hidden){
      const code=$('inviteCode').value.trim()
      try{
        const response=await fetch('/signin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})})
        if(!response.ok)throw Error()
      }catch{
        $('join').disabled=false
        return status('Check your invite code or ask the host for a new one.')
      }
      $('signIn').hidden=true
      $('changeInvite').hidden=false
      $('inviteCode').value=''
      if(!lobby.open)return
    }
    status('Connecting your aircraft…')
    const url=new URL('/room',location.href)
    url.protocol=location.protocol==='https:'?'wss:':'ws:'
    const ws=socket=new WebSocket(url)
    checkInput()
    ws.binaryType='arraybuffer'
    const timeout=setTimeout(()=>{if(socket===ws&&me<0)close('No response. Check your LAN connection and retry.')},12000)
    ws.onopen=()=>{if(socket===ws)send({type:'join',name,source:lobbyInput(false).source,rates:pilot.rates,tuning:pilot.tuning,tilt:input.tilt,mapId:Number($('map').value),teamSize:Number($('teamSize').value)})}
    ws.onmessage=({data})=>{
      if(socket!==ws)return
      if(typeof data==='string'){
        const msg=JSON.parse(data)
        if(msg.type==='room'){
          clearTimeout(timeout)
          localStorage.setItem('rotor-pilot-name',name)
          roster(msg)
        }
      }else if(me>=0){
        const frame=unpack(data,me)
        const first=!playing
        if(first){playing=true;lobby.close()}
        receive(frame,first)
      }
    }
    ws.onclose=e=>{
      clearTimeout(timeout)
      if(socket!==ws)return
      close(e.reason||'Disconnected from the arena. Check the host and rejoin.')
      if(online&&!e.reason)$('changeInvite').hidden=false
      if(!lobby.open)lobby.showModal()
    }
  }
  $('kickoff').onclick=()=>{
    $('kickoff').disabled=true
    send({type:'start',botAim:Number($('botAim').value)})
  }
  $('leaveRoom').onclick=()=>{close();lobby.close()}
  lobby.oncancel=()=>close()
  window.addEventListener('pagehide',()=>socket?.close())
  return {send,close,get active(){return !!socket},get playing(){return playing}}
}
