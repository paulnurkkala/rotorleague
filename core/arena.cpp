#include "arena.h"

namespace {
constexpr float dt=1.f/250, radius=.8f, catchRange=1.35f, rim=.23f;
constexpr float gravity=3.85f, drag=.45f, pace=1.2f, spinLift=5.4f;
constexpr float smallRadius=.46f, pickupRange=1.55f, ramRange=1.12f;
constexpr int respawnTicks=1000, armedTicks=500;
constexpr int goalPoints=100,savePoints=80,knockoutPoints=40,goalieBonus=40,carrierBonus=20,assistPoints=25,targetPoints=10;
constexpr int stunTicks=250;
constexpr int duration=300*250;
Match game;
unsigned external;
int teamSize=3;
enum Mode { MatchPlay, TestFlight, Drill };
Mode mode;
bool goldAtFloor, icingCredited;
int immune, thrower, lock, lastCarrier;
constexpr int exchangeTicks=125, flickCooldown=70;
int previousHolder,exchangeTick;
int receiver, passTicks;
int cooldown[6], passTeam;
int glancing[6], bumpGuard[6];
int spent[6], weaponTarget[6];
struct BludgeonFlight {
  bool banked, clearingDrop;
  int knockouts;
};
BludgeonFlight flights[6];
float weaponCharge[6];
// Each wind-up gets a repeatable aiming error. The visible sight is the
// actual release direction, including the bot's tracking delay.
struct BotAim {
  float horizontal,vertical,lead;
  Vec tracked;
};
BotAim sights[6];
float aimSpread,aimDelay;
float thrustScale=1;
bool tangled[6][6];
Vec cameraUp[6],spin;
float plannedCharge;
int entered[6];
Vec wings[2][2];
int openingPickup[6],openingCharge[6];
int shooter,assistant;
bool onTarget;
Vec previous[6];
struct Route { Vec goal,via; int check; bool turn; };
Route routesByPilot[6];
// Sample decisions on possession changes, never per simulation tick.
// Keeping the seed explicit lets tests and replays reproduce a match.
unsigned rng;
float pick(float low,float high){
  rng=1664525u*rng+1013904223u;
  return low+(high-low)*float(rng>>8)/16777216.f;
}
enum Run { ClearKeeper, Wing, CutInside, DropBack };
struct Plan {
  Run run;
  int screenUntil;
  float wing, height, delay, range, gate, shotY, shotZ, sweep;
};
Plan plans[2];
int lastClear[2];
void planAttack(int team){
  Plan& p=plans[team];
  bool allowClear=game.tick-lastClear[team]>2500;
  p.run=Run(int(pick(allowClear?0:1,4)));
  p.screenUntil=0;
  p.wing=pick(0,1)<.5f?-1:1;
  p.height=pick(-4,7);
  p.delay=pick(.12f,.52f);
  // Start the wind-up early. A carrier can close another 10 m while charging.
  p.range=pick(26,40);
  p.gate=pick(5,18);
  p.shotY=pick(-1.65f,1.65f);
  p.shotZ=pick(-1.2f,1.5f);
  p.sweep=pick(3,9);
}

float minf(float a,float b){return a<b?a:b;}
float maxf(float a,float b){return a>b?a:b;}
float clamp(float a,float lo,float hi){return minf(hi,maxf(a,lo));}
Vec operator+(Vec a,Vec b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
Vec operator-(Vec a,Vec b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
Vec operator*(Vec a,float v){return {a.x*v,a.y*v,a.z*v};}
float dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
float length(Vec a){return __builtin_sqrtf(dot(a,a));}
Vec unit(Vec a){return a*(1/maxf(.00001f,length(a)));}
Vec cross(Vec a,Vec b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
Vec limit(Vec a,float v){return length(a)>v?unit(a)*v:a;}
float sign(int i){return i<3?1.f:-1.f;}
bool bot(int i){return !(external&(1u<<i));}
bool unavailable(int i){return game.respawn[i]||game.stun[i];}
void acquire(int i){
  sights[i]={pick(-1,1),pick(-1,1),pick(.72f,1.08f),{}};
}
Vec track(int i,Vec desired){
  Vec& last=sights[i].tracked;
  Vec target=unit(desired);
  last=length(last)<.5f?target:unit(last+(target-last)*(dt/(aimDelay+dt)));
  return last;
}
Bludgeon& weapon(int k){return k==5?game.midfield:game.bludgeons[k];}
void stage(int k){
  auto& b=weapon(k);
  b={};
  b.owner=b.shooter=-1;
  float side=k<2?1.f:-1.f;
  b.pos={k>=4?0.f:-side*(game.goalX-10),(k%2?1.f:-1.f)*side*27,game.goalZ};
  flights[k]={};
  spent[k]=0;
}
bool goalie(int i){return game.goalies[0]==i||game.goalies[1]==i;}
void crease(){
  const float creaseRadius=3*game.goalR;
  for(int end=0;end<2;end++){
    const float goalX=end?game.goalX:-game.goalX;
    int first=-1;
    // Blue defends -X and Orange defends +X. Attackers never join the queue.
    for(int i=end*3;i<end*3+teamSize;i++){
      int& since=entered[i];
      const Vec& pos=game.pilots[i].pos;
      const float dx=pos.x-goalX;
      if(game.respawn[i]||dx*dx+pos.y*pos.y>creaseRadius*creaseRadius){since=0;continue;}
      if(!since)since=int(game.tick);
      if(first<0||since<entered[first])first=i;
    }
    game.goalies[end]=first;
  }
}
int held(int i){
  for(int k=0;k<6;k++)if(weapon(k).owner==i)return k;
  return -1;
}
void spawn(int i){
  routesByPilot[i]={};
  sights[i]={};
  game.pilots[i]={game.starts[i],{}, {sign(i),0,0},0,0,0,5,0};
  previous[i]=game.starts[i];
  cameraUp[i]={0,0,1};
  game.facing[i]={sign(i),0,0};
  game.bump[i]=glancing[i]=bumpGuard[i]=0;
  for(int j=0;j<6;j++)tangled[i][j]=tangled[j][i]=false;
  game.stun[i]=cooldown[i]=0;
  game.basher[i]=-1;
  game.respawn[i]=0;
  game.knockoutCount[i]=0;
  game.killer[i]=weaponTarget[i]=-1;
}
// Reserve a wing at impact so the preview and the eventual return agree.
// If both wings are occupied, stagger a third return down the same sideline.
void reserveWing(int i){
  if(mode!=MatchPlay)return;
  const int preferred=pick(0,1)<.5f?0:1;
  float best=-1;
  for(int n=0;n<4;n++){
    const int wing=(preferred+n)%2;
    Vec spot=wings[i/3][wing];
    if(n>=2)spot.x-=sign(i)*4;
    float clearance=4;
    for(int j=0;j<6;j++){
      if(i==j||game.respawn[j]<0)continue;
      const Vec other=game.respawn[j]?game.starts[j]:game.pilots[j].pos;
      clearance=minf(clearance,length(spot-other));
    }
    if(clearance<=best)continue;
    best=clearance;
    game.starts[i]=spot;
    game.lane[i]=wing?1:-1;
    openingPickup[i]=i/3*2+wing;
    if(best>=4)break;
  }
}
void kickoff(){
  planAttack(0);planAttack(1);
  float lane=pick(-2.5f,2.5f);
  for(int team=0;team<6;team+=3){
    int center=int(pick(0,teamSize));
    int wing=pick(0,1)<.5f?-1:1;
    for(int j=0;j<3;j++){
      int i=team+j;
      const int firstWing=teamSize==2?1-center:(center+1)%3;
      int role=j==center?0:(j==firstWing?wing:-wing);
      game.lane[i]=role;
      float side=sign(i);
      game.starts[i]={-side*((role?28.f:23.f)+pick(-1.6f,1.6f)),
        lane+side*role*15+pick(-1,1)*(role?1.9f:.55f),game.goalZ};
      if(role)wings[team/3][role>0]=game.starts[i];
      openingPickup[i]=role?team/3*2+(role>0):-1;
      spawn(i);
      // Keep the vacant wing's bludgeon in play. Its seat cannot fly,
      // collide, be targeted or return during this match.
      if(j>=teamSize)game.respawn[i]=-1;
    }
  }
  for(int i=0;i<6;i++)openingCharge[i]=int(pick(580,1020));
  game.owner=thrower=lastCarrier=previousHolder=-1;
  shooter=assistant=-1;
  plannedCharge=0;
  onTarget=false;
  game.scorer=game.assister=-1;
  game.iced=game.iceTick=0;
  game.icePilot=-1;
  immune=lock=0;
  game.kickoffAge=0;
  game.countdown=750;
  passTicks=0;
  passTeam=receiver=-1;
  game.releaseSlot=-1;
  // Meet the opening sprint near goal height despite the faster drop.
  game.ball={0,lane,game.goalZ+7.5f};
  game.velocity={};
  spin={};
  for(float& keeper:game.goalies)keeper=-1;
  for(int& t:entered)t=0;
  for(int k=0;k<6;k++){
    auto& w=weapon(k);
    if(w.fireTick&&game.tick-w.fireTick<5000){w.armed=0;w.owner=-2;}
    else stage(k);
  }
}
void dropWeapon(int i){
  int k=held(i);
  if(k<0)return;
  Bludgeon& b=weapon(k);
  b.owner=-1;
  b.vel=unit(game.facing[i]+Vec{0,0,.35f})*6;
  spent[k]=90;
  game.pilots[i].charge=0;
}
void save(int i){
  if(game.iced||!onTarget||shooter<0||i/3==shooter/3)return;
  game.stats[i].saves++;
  game.stats[i].points+=savePoints;
  onTarget=false;
}
void take(int i,Vec incoming){
  previousHolder=game.owner>=0?int(game.owner):thrower;
  exchangeTick=int(game.tick);
  save(i);
  assistant=game.owner<0&&shooter>=0&&shooter!=i&&shooter/3==i/3?shooter:-1;
  shooter=-1;
  game.iced=0;
  onTarget=false;
  dropWeapon(i);
  // A completed pass unlocks a direct shot until the opposition recovers.
  if(game.owner<0&&thrower>=0&&i!=thrower&&sign(i)==sign(thrower))passTeam=i/3;
  else if(passTeam!=i/3)passTeam=-1;
  Pilot& p=game.pilots[i];
  planAttack(i/3);
  Vec relative=incoming-p.vel;
  // A matched pass is nearly free. A head-on catch exchanges momentum,
  // then temporarily increases the load on the airframe.
  p.shock=clamp((length(relative)-3)/32,0,1);
  p.vel=p.vel+limit(relative*.095f,4);
  p.vel.z-=.38f;
  p.caught=p.charge=0;
  game.owner=i;
  receiver=-1;
  passTicks=0;
  plannedCharge=0;
  immune=88;
  lock=0;
  lastCarrier=-1;
}
void wall(float& x,float& v,float lo,float hi,float bounce){
  if(x<lo){x=lo;v=maxf(v,-bounce*v);}
  if(x>hi){x=hi;v=minf(v,-bounce*v);}
}
// Foundry: one set of solids for the renderer, flights, impacts and forecasts.
// Each box is center and half-extents, in metres. Reflect across both axes.
struct Block{Vec center,half;};
constexpr Block quarter[]={
  {{10,15,14},{2,1,14}}, {{10,25,14},{2,1,14}},
  {{10,20,9},{4,7,.65f}}, {{10,20,20},{4,7,.65f}},
  {{10,20,28},{4,7,.65f}}, {{0,10,6},{2,1.5f,6}}
};
constexpr int perSide=sizeof(quarter)/sizeof(Block);
constexpr int nBlocks=2+4*perSide-2;
Block blocks[nBlocks];
void buildFoundry(){
  int k=0;
  for(float x=-1;x<=1;x+=2){
    blocks[k++]={{x*33,0,13},{2,8,13}};
    for(float y=-1;y<=1;y+=2)for(Block b:quarter){
      if(!b.center.x&&x<0)continue;
      b.center.x*=x;b.center.y*=y;
      blocks[k++]=b;
    }
  }
}
void collideBlock(Vec& p,Vec& v,float r,float bounce,const Block& b){
  Vec d=p-b.center,h=b.half;
  float x=h.x-__builtin_fabsf(d.x),y=h.y-__builtin_fabsf(d.y),z=h.z-__builtin_fabsf(d.z);
  if(x<=-r||y<=-r||z<=-r)return;
  Vec offset=d-Vec{clamp(d.x,-h.x,h.x),clamp(d.y,-h.y,h.y),clamp(d.z,-h.z,h.z)};
  float distance=length(offset);
  if(distance>=r)return;
  Vec n;
  if(distance>.00001f)n=offset*(1/distance);
  else{
    // A carried ball can be released partly inside a slab. Use the nearest face.
    distance=-minf(x,minf(y,z));
    if(x<=y&&x<=z)n={d.x<0?-1.f:1.f,0,0};
    else if(y<=z)n={0,d.y<0?-1.f:1.f,0};
    else n={0,0,d.z<0?-1.f:1.f};
  }
  p=p+n*(r-distance);
  v=v-n*((1+bounce)*minf(0,dot(v,n)));
}
void bounds(Vec& p,Vec& v,float r,float bounce,float vertical=.88f){
  const float a=game.length*.5f,b=game.width*.5f;
  wall(p.x,v.x,-a+r,a-r,bounce);
  wall(p.y,v.y,-b+r,b-r,bounce);
  // Three tangent planes per corner, at 22.5, 45 and 67.5 degrees.
  float sx=p.x<0?-1.f:1.f,sy=p.y<0?-1.f:1.f;
  Vec center={sx*(a-game.corner),sy*(b-game.corner),0};
  if((p.x-center.x)*sx>0&&(p.y-center.y)*sy>0){
    const Vec facets[]={{sx*.92387953f,sy*.38268343f,0},
                        {sx*.70710678f,sy*.70710678f,0},
                        {sx*.38268343f,sy*.92387953f,0}};
    for(Vec n:facets){
      float depth=dot(p-center,n)-game.corner+r;
      if(depth<=0)continue;
      p=p-n*depth;
      v=v-n*((1+bounce)*maxf(0,dot(n,v)));
    }
  }
  wall(p.z,v.z,r,game.height-r,bounce*vertical);
  if(game.mapId)for(const Block& b:blocks)collideBlock(p,v,r,bounce,b);
  for(float side=-1;side<=1;side+=2){
    if(p.x*side<game.goalX-6)continue;
    Vec c={side*game.goalX,0,game.goalZ};
    // Three two-sided finite boards at 45 degrees. Closest point on
    // the rectangle also handles the lips and corners at high speed.
    for(int k=0;k<3;k++){
      float dir=k%2?-1.f:1.f;
      Vec out=k<2?Vec{0,dir,0}:Vec{0,0,dir};
      Vec center=c+out*game.boardOffset-Vec{side*game.boardInset,0,0};
      Vec span=k<2?Vec{0,0,1}:Vec{0,1,0};
      Vec slope=(Vec{side,0,0}-out)*.70710678f;
      Vec gap=p-center;
      float w=game.boardWidth*.5f,h=game.boardHeight*.5f;
      Vec d=gap-span*clamp(dot(gap,span),-w,w)-slope*clamp(dot(gap,slope),-h,h);
      float distance=length(d);
      if(distance>=r+.09f)continue;
      Vec n=distance<.00001f?(out+Vec{side,0,0})*.70710678f:d*(1/distance);
      p=p+n*(r+.09f-distance);
      v=v-n*((1+bounce)*minf(0,dot(n,v)));
    }
    Vec radial={0,p.y,p.z-c.z};
    if(length(radial)<.001f)continue;
    Vec d=p-(c+unit(radial)*game.goalR);
    if(length(d)<r+rim){
      Vec n=unit(d);
      p=p+n*(r+rim-length(d));
      v=v-n*((1+bounce)*minf(0,dot(n,v)));
    }
  }
}
// The launch frame sets the spin axis once. Lift bends with the ball's
// velocity, decaying as drag takes speed out of the shot.
Vec backspin(int i){
  const Pilot& p=game.pilots[i];
  return cross(unit(p.aim),cameraUp[i])*(p.charge*spinLift/38);
}
void drift(Vec& p,Vec& v,float step,Vec rotation){
  v=v+cross(rotation,limit(v,38))*step;
  v.z-=gravity*step;
  v=v*(1-drag*step);
  p=p+v*step;
  bounds(p,v,radius,.85f);
}
Vec launch(const Pilot& p){return unit(p.aim)*(12+26*p.charge)+p.vel*.65f;}
Vec socket(const Pilot& p){
  return {clamp(p.pos.x,radius-game.length/2,game.length/2-radius),
          clamp(p.pos.y,radius-game.width/2,game.width/2-radius),maxf(radius,p.pos.z-.82f)};
}
// Only a front-to-back crossing by the trailing edge of free gold counts.
// Use the same time of crossing for the sight and the race against a catch.
bool crossesLine(Vec from,Vec to,float side,Vec& point,float until=2){
  const float line=game.goalX+radius;
  if(from.x*side>=line||to.x*side<line)return false;
  float t=(line-from.x*side)/((to.x-from.x)*side);
  if(t>until)return false;
  point=from+(to-from)*t;
  return true;
}
bool insideRing(Vec point){
  // bounds() already resolves the sphere against the round wire. At this
  // depth only the trailing point is in the hoop plane. Subtracting the
  // full ball radius again here would wrongly reject clean angled exits.
  return length({0,point.y,point.z-game.goalZ})<=game.goalR-rim;
}
// One shared prediction for the reticle, shot credit and saves. It
// includes the actual surface rebounds, drag and spin at match rate.
Shot predict(Vec pos,Vec v,Vec rotation,float side){
  Shot shot={};
  for(int n=1;n<=750;n++){
    Vec old=pos;
    drift(pos,v,dt,rotation);
    if(n%25==0)shot.path[n/25-1]=pos;
    Vec point;
    if(!shot.scores&&crossesLine(old,pos,side,point)){
      bool scores=insideRing(point);
      if(shot.reaches&&!scores)continue;
      shot.crossing=point;
      shot.reaches=n*dt;
      shot.scores=scores;
    }
  }
  return shot;
}
enum Intent { Redirect, ManualThrow, GoalShot, Pass };
void strike(int i,Intent intent=Redirect){
  shooter=i;
  game.iced=game.ball.x*sign(i)<0;
  icingCredited=false;
  Shot path=predict(game.ball,game.velocity,spin,sign(i));
  onTarget=path.scores;
  // Intent is known for bot shots, including those stopped by the rim.
  // For human throws also recognize a near miss that falls just short.
  bool attempt=intent==GoalShot||(intent!=Pass&&path.reaches);
  if(intent==ManualThrow&&!attempt){
    Vec goal={sign(i)*game.goalX,0,game.goalZ};
    for(Vec sample:path.path)if(length(sample-goal)<minf(length(game.ball-goal),game.goalR+radius+rim)){
      attempt=true;
      break;
    }
  }
  if(onTarget||attempt)game.stats[i].shots++;
  if(onTarget){
    game.stats[i].onTarget++;
    if(!game.iced)game.stats[i].points+=targetPoints;
  }
}
void deflection(int i){
  if(shooter<0||game.iced)return;
  if(onTarget&&predict(game.ball,game.velocity,spin,sign(shooter)).scores)return;
  if(i>=0)save(i);
  onTarget=false;
}
void score(int team){
  // A long shot is still live behind the ring. A rebound cannot earn
  // repeated bonuses until another shot or redirect establishes a new origin.
  if(game.iced&&shooter>=0&&shooter/3==team){
    if(!icingCredited){
      game.stats[shooter].points+=targetPoints;
      game.iceTick=game.tick;
      game.icePilot=shooter;
      icingCredited=true;
    }
    onTarget=false;
    return;
  }
  if(mode==TestFlight){game.ball={0,0,game.goalZ};game.velocity=spin={};return;}
  if(team==0)game.blue++;else game.orange++;
  if(shooter>=0&&shooter/3==team){
    game.scorer=shooter;
    game.stats[shooter].goals++;
    game.stats[shooter].points+=goalPoints;
    if(assistant>=0&&assistant!=shooter&&assistant/3==team){
      game.assister=assistant;
      game.stats[assistant].assists++;
      game.stats[assistant].points+=assistPoints;
    }
  }
  game.lastGoal=team;
  game.restart=500;
}
// Earliest contact of two moving spheres in this tick, or 2 for no hit.
float hitTime(Vec from,Vec to,Vec otherFrom,Vec otherTo,float range){
  Vec a=from-otherFrom, d=to-otherTo-a;
  float aa=dot(d,d), b=dot(a,d), c=dot(a,a)-range*range;
  if(c<=0)return 0;
  float disc=b*b-aa*c;
  if(disc<0||aa<1e-12f)return 2;
  float t=(-b-__builtin_sqrtf(disc))/aa;
  return t>=0&&t<=1?t:2;
}
// A -> B -> A within half a second of B taking possession. This also
// covers a throw back after a tackle, without depending on the throw lock.
bool quickReturn(int from,int to){
  return from>=0&&from!=to&&previousHolder==to&&game.tick-exchangeTick<=exchangeTicks;
}
void flickLoose(int from,int to){
  if(game.owner>=0){
    game.ball=socket(game.pilots[from]);
    game.pilots[from].charge=0;
  }
  Vec line=game.pilots[to].pos-game.pilots[from].pos;
  line.z=0;
  line=length(line)>.001f?unit(line):Vec{1,0,0};
  // Scatter across the pair, not through one of the two catch volumes.
  Vec flick=Vec{-line.y,line.x,0}*(pick(0,1)<.5f?-1.f:1.f);
  flick=flick+line*pick(-.45f,.45f);
  flick.z=pick(.24f,.56f);
  game.velocity=unit(flick)*pick(13,18);
  game.owner=previousHolder=thrower=lastCarrier=-1;
  receiver=passTeam=-1;
  immune=lock=passTicks=0;
  plannedCharge=0;
  spin={};
  glancing[from]=glancing[to]=flickCooldown;
  deflection(to);
}
bool scoreCrossing(Vec from,Vec to,float until=2){
  for(float side=-1;side<=1;side+=2){
    Vec point;
    if(crossesLine(from,to,side,point,until)&&insideRing(point)){
      score(side>0?0:1);
      return true;
    }
  }
  return false;
}
void ballStep(){
  if(game.owner>=0){
    Pilot& p=game.pilots[int(game.owner)];
    game.ball=socket(p);
    game.velocity=p.vel;
    if(game.bump[int(game.owner)])return;
    if(p.hold){
      p.charge=minf(1,p.charge+dt);
      return;
    }
    if(!p.charge)return;
    game.velocity=launch(p);
    game.releaseTick=game.tick;
    game.releaseSlot=game.owner;
    game.releasePower=p.charge;
    game.releasePos=game.ball;
    spin=backspin(int(game.owner));
    int slot=int(game.owner);
    strike(slot,!bot(slot)?ManualThrow:(receiver>=0?Pass:GoalShot));
    if(receiver>=0)passTicks=200;
    thrower=int(game.owner);
    lock=100;
    game.owner=-1;
    p.charge=0;
  }
  Vec old=game.ball;
  drift(game.ball,game.velocity,dt,spin);
  goldAtFloor=game.ball.z<=radius;
  // Earliest swept intersection, relative to each moving pilot.
  float first=2;
  int next=-1;
  for(int i=0;i<6;i++){
    if(unavailable(i)||glancing[i]||(i==thrower&&lock))continue;
    float t=hitTime(old,game.ball,previous[i],game.pilots[i].pos,catchRange*(goalie(i)?2:1));
    if(t<first){first=t;next=i;}
  }
  if(scoreCrossing(old,game.ball,first)||next<0)return;
  Pilot& hit=game.pilots[next];
  Vec center=previous[next]+(hit.pos-previous[next])*first;
  Vec contactPoint=old+(game.ball-old)*first;
  Vec normal=unit(contactPoint-center);
  if((mode==TestFlight||game.kickoffAge>750)&&held(next)<0&&dot(normal,game.facing[next])>=-.08f){
    if(quickReturn(thrower,next))flickLoose(thrower,next);
    else take(next,game.velocity);
    return;
  }
  // Bump in the moving drone's frame. Move outside the catch
  // sphere so the next tick cannot immediately convert it to a catch.
  const float closing=maxf(0,dot(hit.vel-game.velocity,normal));
  Vec rebound=normal*(1.68f*closing);
  game.velocity=game.velocity+rebound;
  hit.vel=hit.vel-limit(rebound*.055f,2.5f);
  game.ball=hit.pos+normal*(catchRange*(goalie(next)?2:1)+.03f);
  spin=spin*.4f;
  glancing[next]=45;
  passTicks=0;
  receiver=-1;
  bounds(game.ball,game.velocity,radius,.85f);
  // Separating a rear impact can itself carry the tail across the line.
  if(!scoreCrossing(contactPoint,game.ball))deflection(next);
}
void destroyPilot(int i,int k,Vec impact,Vec contactPoint,Vec goldAtHit){
  BludgeonFlight& flight=flights[k];
  Pilot& p=game.pilots[i];
  // Freeze roles at impact. A waiting teammate may inherit the crease
  // immediately, even during a piercing shot.
  const bool carrier=game.owner==i,keeper=goalie(i);
  const Vec homeGoal={-sign(i)*game.goalX,0,game.goalZ};
  const bool bonus=keeper&&length(goldAtHit-homeGoal)<=game.length*.25f;
  if(carrier){
    game.owner=-1;
    thrower=lastCarrier=previousHolder=-1;
    receiver=passTeam=-1;
    passTicks=0;
    spin={};
    // The drone absorbs part of the blow. A central hit drives the ball
    // down the shot line, while an off-center strike also knocks it sideways.
    game.ball=socket(p);
    Vec relative=impact-p.vel;
    Vec direction=unit(unit(relative)+unit(game.ball-contactPoint)*.8f);
    game.velocity=p.vel+direction*clamp(length(relative)*.55f,20,55);
    assistant=-1;
    strike(int(weapon(k).shooter));
    flight.clearingDrop=true;
  }
  if(receiver==i){receiver=-1;passTicks=0;}
  dropWeapon(i);
  reserveWing(i);
  game.respawn[i]=respawnTicks;
  if(keeper)crease();
  game.killer[i]=weapon(k).shooter;
  game.knockoutCount[i]=++flight.knockouts;
  PilotStats& stats=game.stats[int(game.killer[i])];
  stats.knockouts++;
  stats.points+=knockoutPoints+(bonus?goalieBonus:0)+(carrier?carrierBonus:0);
  game.stun[i]=game.bump[i]=0;
  p.vel={};
  p.hold=p.charge=0;
}
void disarm(int k){
  Bludgeon& b=weapon(k);
  b.armed=0;
  b.owner=-2; // hidden until the station refills
  b.vel={};
}
float bludgeonSpeed(float charge){return 48+42*charge;}
// Playtest assist for human throws. Bots already lead their targets in ai().
constexpr float seeker=.20f;
Vec bludgeonAim(int i){
  const Pilot& p=game.pilots[i];
  Vec aim=unit(p.aim),best=aim;
  if(bot(i)||seeker==0)return aim;
  float alignment=.94f; // within roughly 20 degrees of the reticle
  float speed=bludgeonSpeed(p.charge);
  for(int j=i<3?3:0,end=j+3;j<end;j++){
    if(game.respawn[j])continue;
    const Pilot& target=game.pilots[j];
    Vec gap=target.pos-p.pos;
    float score=dot(unit(gap),aim);
    if(score<=alignment)continue;
    Vec lead=gap;
    for(int n=0;n<3;n++)lead=gap+target.vel*(length(lead)/speed);
    const float distance=length(lead);
    if(distance>speed*armedTicks*dt)continue;
    // Preserve bank shots and avoid pulling aim toward occluded opponents.
    const Vec ray=unit(lead);
    bool blocked=false;
    for(float d=.5f;d<distance;d+=.5f){
      Vec point=p.pos+ray*d,v=ray;
      bounds(point,v,smallRadius,1,1);
      if(dot(v,ray)<.9999f){blocked=true;break;}
    }
    if(blocked)continue;
    best=ray;
    alignment=score;
  }
  return unit(aim+limit(best-aim,.34f)*seeker);
}
void bludgeonStep(int k,Vec oldBall){
  Bludgeon& b=weapon(k);
  BludgeonFlight& flight=flights[k];
  if(b.owner==-2){
    if(game.tick-b.fireTick>=5000)stage(k);
    return;
  }
  if(spent[k])spent[k]--;
  if(b.owner>=0){
    int i=int(b.owner);
    Pilot& p=game.pilots[i];
    b.pos=socket(p);
    b.vel=p.vel;
    if(game.bump[i]||game.stun[i])return;
    if(p.hold){p.charge=minf(1,p.charge+dt);return;}
    if(!p.charge)return;
    b.shooter=i;
    b.owner=-1;
    b.fireTick=game.tick;
    b.power=p.charge;
    b.armed=armedTicks;
    flight={};
    b.origin=b.pos=p.pos;
    b.vel=bludgeonAim(i)*bludgeonSpeed(p.charge);
    p.charge=0;
  }
  Vec from=b.pos,incoming=b.vel;
  b.pos=b.pos+b.vel*dt;
  bounds(b.pos,b.vel,smallRadius,1,1);
  // Only a reflection off arena geometry ends penetration. The inbound
  // portion of this step can still hit pilots before reaching the wall.
  bool bank=length(b.vel-incoming)>.0001f;
  // Don't give the ball a second impulse as this same shot passes
  // through the socket. Other bludgeons can strike it immediately.
  if(game.owner>=0||(dot(from-oldBall,incoming)>0&&length(from-oldBall)>radius+smallRadius))
    flight.clearingDrop=false;
  float ballTime=game.owner<0&&!flight.clearingDrop?
    hitTime(from,b.pos,oldBall,game.ball,radius+smallRadius):2;
  // Resolve every swept hit in order, including two overlapping hit
  // volumes within a single tick. Respawning pilots leave the sweep.
  for(;;){
    int victim=-1;
    float first=ballTime;
    for(int i=0;i<6;i++){
      if(game.respawn[i])continue;
      if(b.armed){
        if(sign(i)==sign(int(b.shooter)))continue;
      }else if(spent[k]||game.owner==i||held(i)>=0||game.stun[i])continue;
      float t=hitTime(from,b.pos,previous[i],game.pilots[i].pos,b.armed?ramRange:pickupRange);
      if(t<first){first=t;victim=i;}
    }
    if(victim<0)break;
    if(!b.armed){
      Pilot& p=game.pilots[victim];
      b.owner=victim;
      b.pos=socket(p);
      p.caught=p.shock=p.charge=0;
      weaponTarget[victim]=-1;
      weaponCharge[victim]=pick(.4f,.9f);
      return;
    }
    const Vec goldAtHit=oldBall+(game.ball-oldBall)*first;
    destroyPilot(victim,k,incoming,from+(b.pos-from)*first,goldAtHit);
    if(flight.banked){
      b.vel=incoming*(-1);
      disarm(k);
      return;
    }
  }
  if(bank){
    flight.banked=true;
    flight.clearingDrop=false;
  }
  if(ballTime<=1){
    // Normal impulse with 4:1 mass ratio and .78 restitution. Keep
    // tangential motion so a glancing bank does not turn into a launch.
    Vec separation=oldBall+(game.ball-oldBall)*ballTime-(from+(b.pos-from)*ballTime);
    Vec n=length(separation)>.0001f?unit(separation):unit(b.vel-game.velocity);
    float closing=dot(b.vel-game.velocity,n);
    if(closing>0){
      Vec impulse=n*(1.78f*closing/1.25f);
      game.velocity=game.velocity+impulse;
      b.vel=b.vel-impulse*.25f;
      spin=spin*.4f;
      receiver=-1;passTicks=0;
      int hitter=b.armed?int(b.shooter):-1;
      deflection(hitter);
      if(hitter>=0&&!onTarget){
        assistant=shooter;
        strike(hitter);
      }
    }
    b.pos=game.ball-n*(radius+smallRadius+.002f);
    Vec before=b.vel;
    bounds(b.pos,b.vel,smallRadius,1,1);
    if(length(b.vel-before)>.0001f)flight.banked=true;
  }
  if(b.armed&&--b.armed==0)disarm(k);
}
void jolt(int i,float impact){
  if(bumpGuard[i]||game.stun[i])return;
  game.bump[i]=int(clamp(impact*5,18,75));
  bumpGuard[i]=145;
  game.pilots[i].vel.z-=minf(1.6f,.12f*impact);
}
// Only a human may take gold from a friendly bot. Recheck the live
// opposing roster because pilots can join or leave during the match.
bool friendlyTackle(int from,int to){
  if(!bot(from)||bot(to))return false;
  int opposing=to<3?3:0;
  for(int k=opposing;k<opposing+teamSize;k++)if(!bot(k))return false;
  return true;
}
void contact(int i,int j){
  if(game.respawn[i]||game.respawn[j])return;
  Pilot& a=game.pilots[i];Pilot& b=game.pilots[j];
  Vec delta=b.pos-a.pos;
  float d=length(delta);
  if(d>3.5f)tangled[i][j]=false;
  if(d>=1.3f)return;
  Vec normal=d<.0001f?Vec{1,0,0}:unit(delta);
  Vec push=normal*((1.3f-d)*.5f);
  a.pos=a.pos-push;b.pos=b.pos+push;
  float closing=dot(a.vel-b.vel,normal);
  if(closing<=0)return;
  int from=int(game.owner);
  const bool active=!game.stun[i]&&!game.stun[j];
  const bool rivals=sign(i)!=sign(j);
  const int to=from==i?j:i;
  if(active&&!tangled[i][j]&&closing>=2&&(from==i||from==j)&&
     (rivals||friendlyTackle(from,to))){
    if(quickReturn(from,to)){
      flickLoose(from,to);
      tangled[i][j]=true;
    }else if(!immune&&(to!=lastCarrier||!lock)){
      game.pilots[from].charge=0;
      take(to,game.pilots[from].vel);
      lastCarrier=from;
      lock=250;
      tangled[i][j]=true;
      game.pilots[from].vel=game.pilots[from].vel*.45f+normal*(from==i?-5.f:5.f);
    }
  }
  // Only a committed, direct off-ball ram disables a rival. Compare
  // each pilot's speed into contact so a stationary keeper can't bash back.
  if(active&&rivals&&!tangled[i][j]&&from!=i&&from!=j&&closing>=7){
    float va=dot(a.vel,normal),vb=-dot(b.vel,normal);
    int attacker=va>vb?i:j, victim=va>vb?j:i;
    float speed=maxf(va,vb);
    if(!cooldown[victim]&&speed>=8&&speed>minf(va,vb)+1&&
        speed>=.72f*length(game.pilots[attacker].vel)){
      game.stun[victim]=stunTicks;
      game.basher[victim]=attacker;
      cooldown[victim]=stunTicks+375;
      Pilot& hit=game.pilots[victim];
      hit.vel=hit.vel*.55f+normal*(attacker==i?4.f:-4.f);
      hit.vel.z-=1.5f;
      hit.hold=hit.charge=0;
    }
  }
  if(closing>=1.5f){
    jolt(i,closing);
    jolt(j,closing);
  }
  Vec impulse=normal*minf(7,closing*.67f);
  a.vel=a.vel-impulse;b.vel=b.vel+impulse;
}
// The bots fly a reduced-order acceleration envelope. A set bit in the
// external mask replaces this controller with a host flight adapter.
int passTarget(int i){
  const Pilot& p=game.pilots[i];
  int best=-1;
  float score=-1e5f;
  for(int j=i/3*3;j<i/3*3+3;j++){
    const Pilot& mate=game.pilots[j];
    Vec gap=mate.pos-p.pos;
    float dist=length(gap),forward=gap.x*sign(i);
    if(i==j||unavailable(j)||held(j)>=0||dist<6||dist>32||forward< -9||length(p.vel-mate.vel)>23)continue;
    // Bot receivers can turn into an announced pass. A human must
    // already be presenting a catchable side to the passer.
    if(!bot(j)&&dot(game.facing[j],unit(gap))>.08f)continue;
    const Plan& plan=plans[i/3];
    float rank=forward-.25f*dist+(bot(j)?0:15)+plan.wing*gap.y*.35f;
    if(plan.run==DropBack)rank-=forward*.9f;
    for(int k=0;k<6;k++)if(sign(k)!=sign(i)&&!unavailable(k)){
      Vec to=game.pilots[k].pos-p.pos;
      float along=clamp(dot(to,gap)/(dist*dist),0,1);
      if(length(to-gap*along)<2.4f)rank-=30;
    }
    if(rank>score&&rank> -16){score=rank;best=j;}
  }
  return best;
}
// Assign one supporter to clear a keeper. The other stays available
// for a pass, and neither abandons a pass already in flight.
int screen(int team,int& defender){
  const int carrier=int(game.owner);
  if(carrier<0||carrier/3!=team/3)return -1;
  const float side=sign(team);
  Plan& plan=plans[team/3];
  if(plan.run!=ClearKeeper||game.pilots[carrier].pos.x*side<plan.gate)return -1;
  // One committed run per possession. If the keeper dodges, the
  // supporter returns to a passing lane instead of circling for a ram.
  if(plan.screenUntil&&game.tick>=plan.screenUntil){
    plan.run=Wing;
    return -1;
  }
  const Vec goal={side*game.goalX,0,game.goalZ};
  float best=13;
  defender=-1;
  for(int j=0;j<6;j++)if(sign(j)!=side&&!cooldown[j]&&!unavailable(j)){
    float d=length(goal-game.pilots[j].pos);
    if(d<best){defender=j;best=d;}
  }
  if(defender<0)return -1;
  int ally=-1;
  best=37;
  for(int j=team;j<team+3;j++)if(j!=carrier&&j!=receiver&&bot(j)&&!unavailable(j)&&held(j)<0){
    float d=length(game.pilots[j].pos-game.pilots[defender].pos);
    if(d<best){ally=j;best=d;}
  }
  if(ally>=0&&!plan.screenUntil){
    lastClear[team/3]=int(game.tick);
    plan.screenUntil=int(game.tick)+625;
  }
  return ally;
}
// A bot can wind up while rounding a tower. Wait for a clear line to
// the ring before releasing, allowing for the radius of the ball.
bool clearShot(Vec from,Vec goal){
  if(!game.mapId)return true;
  const Vec ray=goal-from;
  for(const Block& block:blocks){
    const Vec start=from-block.center,half=block.half;
    float enter=0,exit=1;
    auto overlap=[&](float offset,float delta,float extent){
      extent+=radius;
      if(__builtin_fabsf(delta)<.00001f)return __builtin_fabsf(offset)<=extent;
      float a=(-extent-offset)/delta,b=(extent-offset)/delta;
      enter=maxf(enter,minf(a,b));
      exit=minf(exit,maxf(a,b));
      return enter<=exit;
    };
    if(overlap(start.x,ray.x,half.x)&&overlap(start.y,ray.y,half.y)&&overlap(start.z,ray.z,half.z))return false;
  }
  return true;
}
// Route against the same shapes that stop a drone, including goal boards,
// the rim and the open floors of Foundry. Only steer, never move a pilot here.
Vec clearance(Vec p,float r){
  Vec velocity={};
  bounds(p,velocity,r,0);
  return p;
}
bool openLane(Vec from,Vec to,float margin=.95f){
  // Samples are less than a metre apart, with room for a .42 m drone
  // between them. Both endpoints have already been cleared.
  const Vec ray=to-from;
  const int steps=int(length(ray))+1;
  const Vec delta=ray*(1.f/steps);
  for(int n=1;n<steps;n++){
    const Vec p=from+delta*float(n);
    const Vec gap=clearance(p,margin)-p;
    if(dot(gap,gap)>.00001f)return false;
  }
  return true;
}
// Search a 3 m grid only for blocked lanes. Skip intermediate cells by
// steering straight to the farthest visible bend.
namespace routes {
constexpr int nx=40,ny=24,nz=16,layer=nx*ny,count=layer*nz;
constexpr unsigned short solid=65535;
static_assert(count<solid);
unsigned short parent[count],queue[count];
int builtMap=-1;
Vec center(int n){
  return {3.f*(n%nx-nx/2)+1.5f,3.f*(n/nx%ny-ny/2)+1.5f,3.f*(n/layer)+1.5f};
}
bool interior(int x,int y,int z){
  return x>0&&x<nx-1&&y>0&&y<ny-1&&z>0&&z<nz-1;
}
void build(){
  for(int n=0;n<count;n++){
    // A solid border keeps all six neighbour indices in bounds.
    parent[n]=solid;
    if(!interior(n%nx,n/nx%ny,n/layer))continue;
    const Vec p=center(n),gap=clearance(p,1.6f)-p;
    if(dot(gap,gap)<.00001f)parent[n]=0;
  }
  builtMap=int(game.mapId);
}
int nearest(Vec p){
  const int x=int(p.x/3+nx/2),y=int(p.y/3+ny/2),z=int(p.z/3);
  int best=0;
  float distance=1e6f;
  for(int k=z-2;k<=z+2;k++)for(int j=y-2;j<=y+2;j++)for(int i=x-2;i<=x+2;i++){
    if(!interior(i,j,k))continue;
    const int n=k*layer+j*nx+i;
    if(parent[n])continue;
    const Vec gap=center(n)-p;
    float d=dot(gap,gap);
    if(d<distance&&openLane(p,center(n))){best=n;distance=d;}
  }
  return best;
}
Vec detour(Vec from,Vec to){
  if(builtMap!=game.mapId)build();
  const int start=nearest(from),end=nearest(to);
  if(!start||!end)return to;
  int tail=0;
  parent[start]=start;
  queue[tail++]=start;
  const int steps[]={1,-1,nx,-nx,layer,-layer};
  for(int head=0;head<tail&&!parent[end];head++){
    const int at=queue[head];
    for(int step:steps)if(!parent[at+step]){
      parent[at+step]=at;
      queue[tail++]=at+step;
    }
  }
  int next=parent[end]?end:start;
  while(next!=start&&!openLane(from,center(next)))next=parent[next];
  for(int i=0;i<tail;i++)parent[queue[i]]=0;
  return center(next);
}
void steer(int i,Vec& target,Vec& follow){
  Route& route=routesByPilot[i];
  const Vec pos=game.pilots[i].pos;
  // Refresh at about 7 Hz, sooner for a change of assignment. The
  // flight controller below still responds at 250 Hz.
  if(game.tick>=route.check||length(target-route.goal)>5){
    const Vec from=clearance(pos,1.05f),to=clearance(target,1.05f);
    route.check=int(game.tick)+36;
    route.goal=target;
    // Tighten only the final approach so a ball resting at a ledge
    // doesn't cause repeated detours. Keep wider margins on grid turns.
    route.turn=!openLane(from,to,length(to-from)<4?.7f:.95f);
    if(route.turn)route.via=detour(from,to);
  }
  if(route.turn){target=route.via;follow={};}
  else target=clearance(target,1.05f);
}
}
void ai(int i,int chaser,int mark){
  Pilot& p=game.pilots[i];
  const Plan& plan=plans[i/3];
  // In triples, swap the default keeper's assignment with whoever took the crease.
  // Chasing, receiving and carrying the ball still take priority.
  const int keeperSlot=int(game.goalies[i/3]);
  int role=i%3;
  if(teamSize==3&&keeperSlot>=0){
    if(keeperSlot==i)role=2;
    else if(role==2)role=keeperSlot%3;
  }
  float side=sign(i);
  Vec goal={side*game.goalX,plan.shotY,game.goalZ+plan.shotZ};
  Vec target,follow={};
  const int pickup=openingPickup[i];
  const bool opening=game.kickoffAge<900&&pickup>=0&&game.owner<0&&
    weapon(pickup).owner<0&&!weapon(pickup).fireTick;
  p.hold=0;
  if(game.owner==i){
    target=goal-Vec{side*8,plan.wing*4,0};
    // Come wide on the nearer wing to open an earlier shot past the tower.
    const bool laneOpen=clearShot(socket(p),goal);
    if(!laneOpen&&p.pos.x*side>0&&p.pos.x*side<31&&__builtin_fabsf(p.pos.y)<13){
      const float wing=__builtin_fabsf(p.pos.y)<2?plan.wing:(p.pos.y>0?1.f:-1.f);
      target.x=side*31;
      target.y=wing*14;
    }
    Vec aim=goal-socket(p);
    float dist=length(aim);
    bool wantsPass=passTeam!=i/3;
    if(!plannedCharge&&wantsPass&&p.caught>plan.delay)receiver=passTarget(i);
    if(receiver>=0){
      const Pilot& mate=game.pilots[receiver];
      aim=mate.pos+limit(mate.vel*.65f,7)-socket(p);
      dist=length(aim);
    }
    // Look for an outlet before shooting. If covered, move laterally to
    // open a lane rather than firing straight into a nearby opponent.
    bool blocked=false;
    float pressure=0;
    for(int k=0;k<6;k++)if(sign(k)!=side&&!unavailable(k)){
      Vec gap=game.pilots[k].pos-p.pos;
      pressure=maxf(pressure,1-length(gap)/11);
      if(length(gap)<5&&dot(gap,aim)>0){
        blocked=true;
        target.y=gap.y>0?-8.f:8.f;
        target.z+=4;
      }
    }
    bool shoot=dist<plan.range&&p.pos.z>game.goalZ-9&&(!wantsPass||p.caught>.9f);
    if(!plannedCharge&&((shoot&&(!blocked||p.caught>2))||receiver>=0)){
      plannedCharge=clamp((dist-4)/30,.34f,.9f);
      acquire(i);
    }
    // Iterate on time to intercept. The ball loses speed to drag, while
    // a receiver can continue carrying its velocity into the catch.
    Vec offset=(receiver>=0?game.pilots[receiver].pos:goal)-socket(p);
    const bool shooting=plannedCharge&&receiver<0;
    if(shooting){
      const BotAim& sight=sights[i];
      float lateral=length(cross(p.vel,unit(offset)));
      float spread=aimSpread*dist*(.124f+.0065f*lateral+.113f*pressure);
      offset=offset+Vec{0,sight.horizontal,sight.vertical}*spread;
    }
    Vec lead=receiver>=0?game.pilots[receiver].vel:Vec{};
    // Holding for an opening can take the charge past the planned power.
    const float power=maxf(plannedCharge,p.charge);
    float speed=12+26*power;
    float t=dist/speed;
    for(int iter=0;iter<5;iter++){
      float travel=t/(1+.225f*t+.017f*t*t);
      aim=offset+lead*t-p.vel*(.65f*travel);
      aim.z+=gravity*(t-travel)/drag;
      aim=aim-cross(cross(unit(offset),Vec{0,0,1}),limit(unit(offset)*speed,38))
        *(.5f*t*t*power*spinLift/(38*1.20f));
      t=clamp(t+(length(aim)-speed*travel)/speed,.075f,1.6f);
    }
    p.aim=shooting?track(i,aim):unit(aim);
    p.hold=p.charge<plannedCharge||(plannedCharge&&blocked&&p.caught<1.5f)||
      (shooting&&(p.pos.x*side<0||!laneOpen));
  }else if(opening){
    target=weapon(pickup).pos;
    follow=weapon(pickup).vel;
  }else if(passTicks&&i==receiver){
    target=p.pos+p.vel;
  }else if(mark>=0){
    const Pilot& keeper=game.pilots[mark];
    Vec intercept=keeper.pos+keeper.vel*clamp(length(keeper.pos-p.pos)/15,0,.7f);
    target=intercept+unit(intercept-p.pos)*7;
  }else if(i==chaser){
    // Match velocity AND close the remaining distance. Pure position
    // following used to leave both chasers hovering above a falling ball.
    float d=length(game.ball-p.pos);
    if(game.owner>=0){
      const Pilot& carrier=game.pilots[int(game.owner)];
      target=carrier.pos+unit(carrier.pos-p.pos)*2;
      follow=limit(carrier.vel,12);
    }else{
      target=game.ball;
      follow=limit(game.velocity,16);
      follow.z-=gravity*clamp(d/12,.15f,.7f);
    }
  }else if(role==2){
    target={-side*(game.goalX-plan.sweep),clamp(game.ball.y*.35f,-6,6),game.goalZ+clamp((game.ball.z-game.goalZ)*.35f,-4,4)};
  }else{
    const bool attack=game.owner>=0&&sign(int(game.owner))==side;
    float wing=plan.wing*(role==0?-1:1);
    float lead=14, width=12;
    if(attack){
      switch(plan.run){
        case Wing: lead=17;width=19;break;
        case CutInside: lead=12;width=5;wing=-wing;break;
        case DropBack: lead=-6;width=10;break;
        case ClearKeeper: break;
      }
    }
    target={clamp(game.ball.x+side*lead,-38,38),wing*width,clamp(game.ball.z+plan.height,5,game.height-4)};
    if(keeperSlot>=0&&keeperSlot!=i)target.x=side*maxf(target.x*side,-game.goalX+4*game.goalR);
  }
  target.z=maxf(.85f,target.z);
  if(game.owner!=i){
    // A receiver can look back while continuing its run. A keeper
    // watches the play instead of facing its station.
    bool receiving=i==receiver&&(passTicks||game.owner>=0);
    bool keeper=role==2&&mark<0&&i!=chaser&&!opening;
    p.aim=unit((receiving||keeper?game.ball:target)-p.pos);
  }
  if(held(i)>=0&&game.kickoffAge>=openingCharge[i]){
    // Lead the carrier or a nearby rival. Keep the target through the
    // wind-up so an evasive turn can spoil the shot.
    int& targetId=weaponTarget[i];
    if(targetId<0||unavailable(targetId)){
      targetId=-1;
      float best=1e6f;
      for(int j=0;j<6;j++)if(sign(j)!=side&&!unavailable(j)){
        float rank=length(game.pilots[j].pos-p.pos)-(j==game.owner?25.f:0.f);
        if(rank<best){best=rank;targetId=j;}
      }
      if(targetId>=0)acquire(i);
    }
    if(targetId>=0){
      const Pilot& enemy=game.pilots[targetId];
      Vec gap=enemy.pos-p.pos;
      const BotAim& sight=sights[i];
      const float distance=length(gap);
      float lead=distance/bludgeonSpeed(weaponCharge[i]);
      Vec direction=unit(gap);
      Vec right=unit(cross(direction,direction.z*direction.z<.98f?Vec{0,0,1}:Vec{0,1,0}));
      Vec up=cross(right,direction);
      float crossing=length(cross(enemy.vel,direction));
      float spread=aimSpread*distance*(.018f+.00035f*distance+.0008f*crossing);
      Vec offset=(right*sight.horizontal+up*sight.vertical)*spread;
      p.aim=track(i,gap+enemy.vel*(lead*sight.lead)+offset);
      p.hold=p.charge<weaponCharge[i]||dot(game.facing[i],p.aim)<.95f;
    }
  }else if(held(i)<0&&!opening&&game.owner!=i&&i!=chaser&&i!=receiver&&role!=2&&mark<0&&plan.run==Wing){
    // An unassigned winger can peel off for a nearby pickup.
    float best=19;
    for(int k=0;k<6;k++){
      const Bludgeon& b=weapon(k);
      float d=length(b.pos-p.pos);
      if(b.owner!=-1||b.armed||spent[k]||d>=best)continue;
      best=d;
      target=b.pos;
      follow=b.vel;
      p.aim=unit(target-p.pos);
    }
  }
  routes::steer(i,target,follow);
  // Limit turns so a bot cannot instantly catch a shot from behind.
  Vec nose=game.facing[i];
  Vec tangent=p.aim-nose*dot(nose,p.aim);
  if(length(p.aim)>.5f){
    if(dot(nose,p.aim)>.9998f)nose=p.aim;
    else{
      if(length(tangent)<.0001f)tangent=cross(nose,nose.z*nose.z<.9f?Vec{0,0,1}:Vec{0,1,0});
      nose=unit(nose+unit(tangent)*(.019f));
    }
    game.facing[i]=nose;
  }
  const float speed=pace*(1+.15f*maxf(0,1-p.load));
  const float horizontal=held(i)<0&&game.owner!=i?1.2f:1.f;
  Vec goalVel=limit((target-p.pos)*1.65f+follow,13.f*speed/(1+.32f*p.load));
  goalVel.x*=horizontal;goalVel.y*=horizontal;
  // Shed the inward velocity after a collision, including any motion
  // inherited from a chase target that just bounced off the same wall.
  const Vec gap=clearance(p.pos,1.f)-p.pos;
  if(dot(gap,gap)>.0001f){
    const Vec away=unit(gap);
    goalVel=goalVel+away*maxf(0,6*length(gap)-dot(goalVel,away));
  }
  if(game.kickoffAge<180)goalVel={};
  // Bots model available thrust as an acceleration limit. Preserve
  // cruise targets, reaction time and unpowered descent.
  Vec accel=limit((goalVel-p.vel)*3.8f,10.5f*speed*thrustScale/(1+.18f*p.load));
  accel.x*=horizontal;accel.y*=horizontal;
  accel.z=clamp(accel.z,-11.5f*speed,10.f*speed*thrustScale);
  p.vel=p.vel+accel*(dt*(goalie(i)?1.25f:1.f));
  p.pos=p.pos+p.vel*dt;
}
}
RL Match* arena_reset(unsigned mask){return arena_reset_seeded(mask,1);}
RL void arena_set_external(int slot,int enabled){
  if(slot<0||slot>=6)return;
  routesByPilot[slot]={};
  if(enabled)external|=1u<<slot;
  else external&=~(1u<<slot);
}
RL void arena_set_thrust(float scale){thrustScale=scale==1.5f?1.5f:1.f;}
RL float arena_thrust(){return thrustScale;}
RL void arena_set_bot_aim(int level){
  aimSpread=level==0 ? 1.35f : level==2 ? .52f : 1.f;
  aimDelay=level==0 ? .125f : level==2 ? .045f : .075f;
}
RL Match* arena_reset_seeded(unsigned mask,unsigned seed){
  return arena_reset_teams(mask,seed,3);
}
RL Match* arena_reset_teams(unsigned mask,unsigned seed,int pilotsPerTeam){
  mode=MatchPlay;
  teamSize=pilotsPerTeam==2?2:3;
  arena_set_bot_aim(1);
  rng=seed;
  lastClear[0]=lastClear[1]=-3000;
  game={};
  external=mask;
  game.length=120;game.width=70;game.height=48;game.corner=12;
  game.goalX=game.length/2-10;game.goalZ=game.height/3;game.goalR=4.5f;
  game.boardInset=1.5f;game.boardOffset=11;game.boardWidth=8;game.boardHeight=6;
  game.lastGoal=game.winner=-1;
  game.remaining=300;
  kickoff();
  return &game;
}
RL const float* arena_obstacles(){buildFoundry();return &blocks[0].center.x;}
RL int arena_obstacle_count(){return nBlocks;}
RL void arena_set_map(int id){
  for(auto& route:routesByPilot)route={};
  game.mapId=id==1;
  if(game.mapId)buildFoundry();
}
RL Match* arena_reset_drill(){
  arena_reset(63);
  mode=Drill;
  game.countdown=0;
  game.kickoffAge=1500;
  return &game;
}
RL Match* arena_test_flight(){
  arena_reset(1);
  mode=TestFlight;
  game.countdown=0;
  game.starts[0]={-23,0,game.goalZ};
  spawn(0);
  for(int i=1;i<6;i++)game.respawn[i]=-1;
  return &game;
}
static void recover(int slot,bool joining){
  if(slot<0||slot>=6||game.restart||game.countdown||game.winner>=0||game.respawn[slot])return;
  const float stun=game.stun[slot],bump=game.bump[slot],basher=game.basher[slot];
  if(!joining&&(stun||bump))return;
  dropWeapon(slot);
  if(game.owner==slot){game.owner=previousHolder=-1;thrower=slot;lock=100;spin={};assistant=-1;}
  reserveWing(slot);
  spawn(slot);
  if(goalie(slot))crease();
  // A pilot taking over a stunned bot still starts on a wing and serves
  // the remaining penalty. A demo already has its own reserved return.
  if(stun){game.stun[slot]=stun;game.basher[slot]=basher;}
  game.bump[slot]=bump;
}
RL void arena_recover(int slot){recover(slot,false);}
RL void arena_join(int slot){
  arena_set_external(slot,1);
  recover(slot,true);
}
RL void arena_step(){
  if(game.winner>=0)return;
  if(game.countdown>0){game.countdown--;return;}
  if(game.restart>0){
    if(--game.restart==0)kickoff();
    return;
  }
  game.tick++;
  game.kickoffAge++;
  if(mode!=TestFlight)game.remaining=maxf(0,duration-game.tick)*dt;
  if(immune)immune--;
  if(passTicks)passTicks--;
  if(lock)lock--;
  for(int team=0;team<6;team+=3){
    int defender=-1;
    int escort=screen(team,defender);
    int chaser=-1;
    float best=1e6f;
    if(game.owner<0||sign(int(game.owner))!=sign(team)){
      for(int k=team;k<team+3;k++)if(bot(k)&&!unavailable(k)&&!(lock&&k==lastCarrier)){
        if(game.kickoffAge<625&&game.owner<0&&game.lane[k]!=0)continue;
        float d=length(game.ball-game.pilots[k].pos);
        if(d<best){best=d;chaser=k;}
      }
    }
    for(int i=team;i<team+3;i++){
      Pilot& p=game.pilots[i];
      if(game.respawn[i]<0)continue;
      if(game.respawn[i]){
        if(--game.respawn[i]==0)spawn(i);
        continue;
      }
      p.caught+=dt;
      float desired=i==game.owner?1+p.shock*maxf(0,1-p.caught)*1.6f:(held(i)>=0?.2f:0);
      p.load+=clamp(desired-p.load,-dt*12,dt*16);
      if(cooldown[i])cooldown[i]--;
      if(glancing[i])glancing[i]--;
      if(bumpGuard[i])bumpGuard[i]--;
      if(game.stun[i]>0||game.bump[i]>0){
        if(game.stun[i])game.stun[i]--;
        if(game.bump[i])game.bump[i]--;
        p.vel.z-=13.8f*dt;
        p.vel=p.vel*(1-.4f*dt);
        p.pos=p.pos+p.vel*dt;
      }else if(bot(i))ai(i,chaser,i==escort?defender:-1);
      bounds(p.pos,p.vel,.42f,.38f);
    }
  }
  for(int i=0;i<6;i++)for(int j=i+1;j<6;j++)contact(i,j);
  crease();
  Vec oldBall=game.ball;
  goldAtFloor=false;
  ballStep();
  if(!game.restart)for(int k=0;k<6;k++)bludgeonStep(k,oldBall);
  for(int i=0;i<6;i++)previous[i]=game.pilots[i].pos;
  if(mode==TestFlight||game.tick<duration)return;
  goldAtFloor|=game.ball.z<=radius;
  if(!game.restart&&(game.overtime||!goldAtFloor))return;
  if(game.blue!=game.orange)game.winner=game.blue>game.orange?0:1;
  else{
    game.overtime=1;
    if(!game.restart)kickoff(); // a tying goal already queued its own kickoff
  }
}
RL void arena_forecast(int slot,float seconds,Vec* out){
  if(!out||slot<0||slot>=6)return;
  auto& p=game.pilots[slot];
  Vec pos=socket(p),v=launch(p);
  Vec rotation=backspin(slot);
  for(int i=0;i<int(clamp(seconds,0,3)*250);i++)drift(pos,v,dt,rotation);
  *out=pos;
}
RL Vec* arena_preview(int slot,float seconds){
  static Vec result;
  arena_forecast(slot,seconds,&result);
  return &result;
}
RL void arena_set_up(int slot,float north,float east,float up){
  if(slot>=0&&slot<6)cameraUp[slot]=unit({north,east,up});
}
RL Shot* arena_shot(int slot){
  static Shot shot;
  shot={};
  if(slot<0||slot>=6)return &shot;
  auto& p=game.pilots[slot];
  shot=predict(socket(p),launch(p),backspin(slot),sign(slot));
  return &shot;
}
// Optical aim up to the first solid surface. Actual gold flight can
// depart from this ray because of inherited velocity, spin and gravity.
RL Vec* arena_aim(int slot){
  static Vec end;
  if(slot<0||slot>=6)return nullptr;
  const Pilot& p=game.pilots[slot];
  const bool gold=game.owner==slot;
  end=gold?socket(p):p.pos;
  Vec direction=!gold&&held(slot)>=0?bludgeonAim(slot):unit(p.aim);
  for(int n=0;n<600;n++){
    end=end+direction*.25f;
    Vec v=direction;
    bounds(end,v,gold?radius:smallRadius,1,1);
    if(dot(v,direction)<.99999f)break;
  }
  return &end;
}
