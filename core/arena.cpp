#include "arena.h"

namespace {
constexpr float dt=1.f/250, radius=.8f, catchRange=1.35f, rim=.23f;
constexpr float gravity=3.85f, drag=.45f, pace=1.2f, spinLift=5.4f;
constexpr float smallRadius=.46f, pickupRange=1.55f, ramRange=1.12f;
constexpr int respawnTicks=750, armedTicks=500;
constexpr int stunTicks=250;
constexpr int duration=300*250;
Match game;
unsigned external;
int immune, thrower, lock, lastCarrier;
int receiver, passTicks;
int cooldown[6], passTeam;
int glancing[6], bumpGuard[6];
int spent[5], weaponTarget[6];
float weaponCharge[6];
bool tangled[6][6];
Vec cameraUp[6],spin;
float plannedCharge;
int kickoffAge;
Vec previous[6];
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
  p.range=pick(17,29);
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
int held(int i){
  for(int k=0;k<5;k++)if(game.bludgeons[k].owner==i)return k;
  return -1;
}
void spawn(int i){
  float side=sign(i);
  Vec p={side*(i%3==2?-44.f:-23.f),side*(i%3==0?0.f:i%3==1?16.f:-7.f),game.goalZ};
  game.pilots[i]={p,{}, {side,0,0},0,0,0,5,0};
  previous[i]=p;
  cameraUp[i]={0,0,1};
  game.facing[i]={side,0,0};
  game.bump[i]=glancing[i]=bumpGuard[i]=0;
  for(int j=0;j<6;j++)tangled[i][j]=tangled[j][i]=false;
  game.stun[i]=cooldown[i]=0;
  game.basher[i]=-1;
  game.respawn[i]=0;
  game.killer[i]=weaponTarget[i]=-1;
}
void kickoff(){
  for(int i=0;i<6;i++)spawn(i);
  game.owner=thrower=lastCarrier=-1;
  immune=lock=0;
  kickoffAge=0;
  passTicks=0;
  passTeam=receiver=-1;
  game.releaseSlot=-1;
  planAttack(0);planAttack(1);
  float lane=game.tick?pick(-6,6):0;
  // Meet the opening sprint near goal height despite the faster drop.
  game.ball={0,lane,game.goalZ+7.5f};
  game.velocity={};
  spin={};
  // Two pickups on each half and one high at midfield. Keep the
  // opening sprint clear, with reachable alternatives on the flanks.
  for(int k=0;k<5;k++){
    Bludgeon& b=game.bludgeons[k];
    b={};
    b.owner=b.shooter=-1;
    spent[k]=0;
    float side=k<2?-1.f:1.f;
    float wing=(k%2?1.f:-1.f)*side;
    b.pos={side*pick(11,20),wing*pick(11,23),game.goalZ+pick(-4,6)};
    if(k==4)b.pos={pick(-8,8),pick(-20,20),pick(27,35)};
    Vec direction={pick(-1,1),-wing*pick(.35f,1),pick(-.55f,.55f)};
    b.vel=unit(direction)*pick(5,8);
  }
}
void dropWeapon(int i){
  int k=held(i);
  if(k<0)return;
  Bludgeon& b=game.bludgeons[k];
  b.owner=-1;
  b.vel=unit(game.facing[i]+Vec{0,0,.35f})*6;
  spent[k]=90;
  game.pilots[i].charge=0;
}
void take(int i,Vec incoming){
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
  for(float side=-1;side<=1;side+=2){
    if(p.x*side<game.goalX-6)continue;
    Vec c={side*game.goalX,0,game.goalZ};
    // Four two-sided finite boards at 45 degrees. Closest point on
    // the rectangle also handles the lips and corners at high speed.
    for(int k=0;k<4;k++){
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
void score(int team){
  if(team==0)game.blue++;else game.orange++;
  game.lastGoal=team;
  if(game.tick>=duration)game.winner=team;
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
    if(receiver>=0)passTicks=200;
    thrower=int(game.owner);
    lock=100;
    game.owner=-1;
    p.charge=0;
  }
  Vec old=game.ball;
  drift(game.ball,game.velocity,dt,spin);
  // Earliest swept intersection, relative to each moving pilot.
  float first=2;
  int next=-1;
  for(int i=0;i<6;i++){
    if(unavailable(i)||glancing[i]||(i==thrower&&lock))continue;
    float t=hitTime(old,game.ball,previous[i],game.pilots[i].pos,catchRange);
    if(t<first){first=t;next=i;}
  }
  for(float s=-1;s<=1;s+=2){
    float line=game.goalX+radius;
    if(old.x*s>=line||game.ball.x*s<line)continue;
    float t=(line-old.x*s)/((game.ball.x-old.x)*s);
    Vec cross=old+(game.ball-old)*t;
    if(t<first&&length({0,cross.y,cross.z-game.goalZ})<=game.goalR-rim-radius){
      score(s>0?0:1);
      return;
    }
  }
  if(next<0)return;
  Pilot& hit=game.pilots[next];
  Vec center=previous[next]+(hit.pos-previous[next])*first;
  Vec normal=unit(old+(game.ball-old)*first-center);
  if(held(next)<0&&dot(normal,game.facing[next])>=-.08f){
    take(next,game.velocity);
    return;
  }
  // Rear impact in the moving drone's frame. Move outside the catch
  // sphere so the next tick cannot immediately convert it to a catch.
  const float closing=maxf(0,dot(hit.vel-game.velocity,normal));
  Vec rebound=normal*(1.68f*closing);
  game.velocity=game.velocity+rebound;
  hit.vel=hit.vel-limit(rebound*.055f,2.5f);
  game.ball=hit.pos+normal*(catchRange+.03f);
  spin=spin*.4f;
  glancing[next]=45;
  passTicks=0;
  receiver=-1;
  bounds(game.ball,game.velocity,radius,.85f);
}
void destroyPilot(int i,int attacker,Vec impact){
  Pilot& p=game.pilots[i];
  if(game.owner==i){
    game.owner=-1;
    thrower=lastCarrier=-1;
    receiver=passTeam=-1;
    passTicks=0;
    spin={};
    game.velocity=p.vel+limit(impact*.16f,12);
  }
  if(receiver==i){receiver=-1;passTicks=0;}
  dropWeapon(i);
  game.respawn[i]=respawnTicks;
  game.killer[i]=attacker;
  game.stun[i]=game.bump[i]=0;
  p.vel={};
  p.hold=p.charge=0;
}
void disarm(int k){
  Bludgeon& b=game.bludgeons[k];
  b.armed=0;
  b.vel=length(b.vel)>.1f?unit(b.vel)*6:Vec{5,3,1};
  spent[k]=50;
}
float bludgeonSpeed(float charge){return 48+42*charge;}
void bludgeonStep(int k,Vec oldBall){
  Bludgeon& b=game.bludgeons[k];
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
    b.origin=b.pos=p.pos;
    b.vel=unit(p.aim)*bludgeonSpeed(p.charge);
    p.charge=0;
  }
  Vec from=b.pos;
  b.pos=b.pos+b.vel*dt;
  bounds(b.pos,b.vel,smallRadius,1,1);
  float first=game.owner<0?hitTime(from,b.pos,oldBall,game.ball,radius+smallRadius):2;
  int victim=-1;
  for(int i=0;i<6;i++){
    if(game.respawn[i])continue;
    if(b.armed){
      if(sign(i)==sign(int(b.shooter)))continue;
    }else if(spent[k]||game.owner==i||held(i)>=0||game.stun[i])continue;
    float t=hitTime(from,b.pos,previous[i],game.pilots[i].pos,b.armed?ramRange:pickupRange);
    if(t<first){first=t;victim=i;}
  }
  if(victim>=0){
    if(b.armed){
      destroyPilot(victim,int(b.shooter),b.vel);
      b.vel=b.vel*(-1);
      disarm(k);
    }else{
      Pilot& p=game.pilots[victim];
      b.owner=victim;
      b.pos=socket(p);
      p.caught=p.shock=p.charge=0;
      weaponTarget[victim]=-1;
      weaponCharge[victim]=pick(.4f,.9f);
    }
  }else if(first<=1){
    // Normal impulse with 4:1 mass ratio and .78 restitution. Keep
    // tangential motion so a glancing bank does not turn into a launch.
    Vec separation=oldBall+(game.ball-oldBall)*first-(from+(b.pos-from)*first);
    Vec n=length(separation)>.0001f?unit(separation):unit(b.vel-game.velocity);
    float closing=dot(b.vel-game.velocity,n);
    if(closing>0){
      Vec impulse=n*(1.78f*closing/1.25f);
      game.velocity=game.velocity+impulse;
      b.vel=b.vel-impulse*.25f;
      spin=spin*.4f;
      receiver=-1;passTicks=0;
    }
    b.pos=game.ball-n*(radius+smallRadius+.002f);
    bounds(b.pos,b.vel,smallRadius,1,1);
  }
  if(b.armed&&--b.armed==0)disarm(k);
}
void jolt(int i,float impact){
  if(bumpGuard[i]||game.stun[i])return;
  game.bump[i]=int(clamp(impact*5,18,75));
  bumpGuard[i]=145;
  game.pilots[i].vel.z-=minf(1.6f,.12f*impact);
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
  bool rivals=sign(i)!=sign(j)&&!game.stun[i]&&!game.stun[j];
  if(rivals&&!immune&&!tangled[i][j]&&closing>=2&&(from==i||from==j)){
    int to=from==i?j:i;
    if(to!=lastCarrier||!lock){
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
  if(rivals&&!tangled[i][j]&&from!=i&&from!=j&&closing>=7){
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
void ai(int i,int chaser,int mark){
  Pilot& p=game.pilots[i];
  const Plan& plan=plans[i/3];
  float side=sign(i);
  Vec goal={side*game.goalX,plan.shotY,game.goalZ+plan.shotZ};
  Vec target,follow={};
  p.hold=0;
  if(game.owner==i){
    target=goal-Vec{side*8,plan.wing*4,0};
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
    for(int k=0;k<6;k++)if(sign(k)!=side&&!unavailable(k)){
      Vec gap=game.pilots[k].pos-p.pos;
      if(length(gap)<5&&dot(gap,aim)>0){
        blocked=true;
        target.y=gap.y>0?-8.f:8.f;
        target.z+=4;
      }
    }
    bool shoot=dist<plan.range&&p.pos.z>game.goalZ-9&&(!wantsPass||p.caught>.9f);
    if(!plannedCharge&&((shoot&&(!blocked||p.caught>2))||receiver>=0))
      plannedCharge=clamp((dist-4)/30,.34f,.9f);
    // Iterate on time to intercept. The ball loses speed to drag, while
    // a receiver can continue carrying its velocity into the catch.
    Vec offset=(receiver>=0?game.pilots[receiver].pos:goal)-socket(p);
    Vec lead=receiver>=0?game.pilots[receiver].vel:Vec{};
    float speed=12+26*plannedCharge;
    float t=dist/speed;
    for(int iter=0;iter<5;iter++){
      float travel=t/(1+.225f*t+.017f*t*t);
      aim=offset+lead*t-p.vel*(.65f*travel);
      aim.z+=gravity*(t-travel)/drag;
      aim=aim-cross(cross(unit(offset),Vec{0,0,1}),limit(unit(offset)*speed,38))
        *(.5f*t*t*plannedCharge*spinLift/(38*1.20f));
      t=clamp(t+(length(aim)-speed*travel)/speed,.075f,1.6f);
    }
    p.aim=unit(aim);
    p.hold=p.charge<plannedCharge||(plannedCharge&&blocked&&p.caught<1.5f);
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
  }else if(i%3==2){
    target={-side*(game.goalX-plan.sweep),clamp(game.ball.y*.35f,-6,6),game.goalZ+clamp((game.ball.z-game.goalZ)*.35f,-4,4)};
  }else{
    const bool attack=game.owner>=0&&sign(int(game.owner))==side;
    float wing=plan.wing*(i%3==0?-1:1);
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
  }
  target.z=maxf(.85f,target.z);
  if(game.owner!=i){
    // A receiver can look back while continuing its run. A keeper
    // watches the play instead of facing its station.
    bool receiving=i==receiver&&(passTicks||game.owner>=0);
    bool keeper=i%3==2&&mark<0&&i!=chaser;
    p.aim=unit((receiving||keeper?game.ball:target)-p.pos);
  }
  if(held(i)>=0){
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
    }
    if(targetId>=0){
      const Pilot& enemy=game.pilots[targetId];
      Vec gap=enemy.pos-p.pos;
      float lead=length(gap)/bludgeonSpeed(weaponCharge[i]);
      p.aim=unit(gap+enemy.vel*(lead*.86f));
      p.hold=p.charge<weaponCharge[i]||dot(game.facing[i],p.aim)<.95f;
    }
  }else if(game.owner!=i&&i!=chaser&&i!=receiver&&i%3!=2&&mark<0&&plan.run==Wing){
    // An unassigned winger can peel off for a nearby pickup.
    float best=19;
    for(int k=0;k<5;k++){
      const Bludgeon& b=game.bludgeons[k];
      float d=length(b.pos-p.pos);
      if(b.owner>=0||b.armed||spent[k]||d>=best)continue;
      best=d;
      target=b.pos;
      follow=b.vel;
      p.aim=unit(target-p.pos);
    }
  }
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
  Vec goalVel=limit((target-p.pos)*1.65f+follow,13.f*speed/(1+.32f*p.load));
  if(kickoffAge<180)goalVel={};
  Vec accel=limit((goalVel-p.vel)*3.8f,10.5f*speed/(1+.18f*p.load));
  accel.z=clamp(accel.z,-11.5f*speed,10.f*speed);
  p.vel=p.vel+accel*dt;
  p.pos=p.pos+p.vel*dt;
}
}
RL Match* arena_reset(unsigned mask){return arena_reset_seeded(mask,1);}
RL Match* arena_reset_seeded(unsigned mask,unsigned seed){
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
RL void arena_recover(int slot){
  if(slot<0||slot>=6||game.restart||game.winner>=0||unavailable(slot)||game.bump[slot])return;
  dropWeapon(slot);
  if(game.owner==slot){game.owner=-1;thrower=slot;lock=100;spin={};}
  spawn(slot);
}
RL void arena_step(){
  if(game.winner>=0)return;
  if(game.restart>0){
    if(--game.restart==0)kickoff();
    return;
  }
  game.tick++;
  kickoffAge++;
  game.remaining=maxf(0,duration-game.tick)*dt;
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
        float d=length(game.ball-game.pilots[k].pos);
        if(d<best){best=d;chaser=k;}
      }
    }
    for(int i=team;i<team+3;i++){
      Pilot& p=game.pilots[i];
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
  Vec oldBall=game.ball;
  ballStep();
  if(!game.restart)for(int k=0;k<5;k++)bludgeonStep(k,oldBall);
  for(int i=0;i<6;i++)previous[i]=game.pilots[i].pos;
  if(game.tick>=duration&&game.blue!=game.orange)game.winner=game.blue>game.orange?0:1;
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
  Vec pos=socket(p),v=launch(p),rotation=backspin(slot);
  const float side=sign(slot),line=game.goalX+radius;
  // One pass at match frequency, including bounces and spin. Interceptions
  // are intentionally unpredictable and excluded from the sight.
  for(int n=1;n<=750;n++){
    Vec old=pos;
    drift(pos,v,dt,rotation);
    if(n%25==0)shot.path[n/25-1]=pos;
    if(!shot.scores&&old.x*side<line&&pos.x*side>=line){
      float t=(line*side-old.x)/(pos.x-old.x);
      Vec point=old+(pos-old)*t;
      bool scores=length({0,point.y,point.z-game.goalZ})<=game.goalR-rim-radius;
      if(shot.reaches&&!scores)continue;
      shot.crossing=point;
      shot.reaches=n*dt;
      shot.scores=scores;
    }
  }
  return &shot;
}
