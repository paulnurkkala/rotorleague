#include "arena.h"

namespace {
constexpr float dt=1.f/250, radius=.8f, catchRange=1.35f, rim=.23f;
constexpr int duration=300*250;
Match game;
unsigned external;
int immune, thrower, lock, lastCarrier;
int receiver, passTicks;
float plannedCharge;
int kickoffAge;
Vec previous[6];

float minf(float a,float b){return a<b?a:b;}
float maxf(float a,float b){return a>b?a:b;}
float clamp(float a,float lo,float hi){return minf(hi,maxf(a,lo));}
Vec operator+(Vec a,Vec b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
Vec operator-(Vec a,Vec b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
Vec operator*(Vec a,float v){return {a.x*v,a.y*v,a.z*v};}
float dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
float length(Vec a){return __builtin_sqrtf(dot(a,a));}
Vec unit(Vec a){return a*(1/maxf(.00001f,length(a)));}
Vec limit(Vec a,float v){return length(a)>v?unit(a)*v:a;}
float sign(int i){return i<3?1.f:-1.f;}
bool bot(int i){return !(external&(1u<<i));}
void spawn(int i){
  float side=sign(i);
  Vec p={side*(i%3==2?-44.f:-23.f),side*(i%3==0?0.f:i%3==1?16.f:-7.f),game.goalZ};
  game.pilots[i]={p,{}, {side,0,0},0,0,0,5,0};
  previous[i]=p;

}
void kickoff(){
  for(int i=0;i<6;i++)spawn(i);
  game.owner=thrower=lastCarrier=-1;
  immune=lock=0;
  kickoffAge=0;
  passTicks=0;
  float lane=((int(game.blue+game.orange)+1)%3-1)*4.f;
  game.ball={0,lane,game.goalZ+4};
  game.velocity={};
}
void take(int i,Vec incoming){
  Pilot& p=game.pilots[i];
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
void bounds(Vec& p,Vec& v,float r,float bounce){
  const float a=game.length*.5f-r,b=game.width*.5f-r;
  wall(p.x,v.x,-a,a,bounce);
  wall(p.y,v.y,-b,b,bounce);
  wall(p.z,v.z,r,game.height-r,bounce*.88f);
  for(float side=-1;side<=1;side+=2){
    Vec c={side*game.goalX,0,game.goalZ};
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
void drift(Vec& p,Vec& v,float step){
  v.z-=1.4f*step;
  v=v*(1-.45f*step);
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
void ballStep(){
  if(game.owner>=0){
    Pilot& p=game.pilots[int(game.owner)];
    game.ball=socket(p);
    game.velocity=p.vel;
    if(p.hold){
      p.charge=minf(1,p.charge+dt);
      return;
    }
    if(!p.charge)return;
    game.velocity=launch(p);
    if(receiver>=0)passTicks=200;
    thrower=int(game.owner);
    lock=100;
    game.owner=-1;
    p.charge=0;
  }
  Vec old=game.ball;
  drift(game.ball,game.velocity,dt);
  // Earliest swept intersection, relative to each moving pilot.
  float first=2;
  int next=-1;
  for(int i=0;i<6;i++){
    if(i==thrower&&lock)continue;
    Vec a=old-previous[i], d=game.ball-game.pilots[i].pos-a;
    float aa=dot(d,d), b=dot(a,d), c=dot(a,a)-catchRange*catchRange;
    float disc=b*b-aa*c;
    if(c>0&&(disc<0||aa<1e-12f))continue;
    float t=c<=0?0:(-b-__builtin_sqrtf(disc))/aa;
    if(t>=0&&t<=1&&t<first){first=t;next=i;}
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
  if(next>=0)take(next,game.velocity);
}
void contact(int i,int j){
  Pilot& a=game.pilots[i];Pilot& b=game.pilots[j];
  Vec delta=b.pos-a.pos;
  float d=length(delta);
  if(d>=1.3f)return;
  Vec normal=d<.0001f?Vec{1,0,0}:unit(delta);
  Vec push=normal*((1.3f-d)*.5f);
  a.pos=a.pos-push;b.pos=b.pos+push;
  float closing=dot(a.vel-b.vel,normal);
  if(closing<=0)return;
  int from=int(game.owner);
  if(sign(i)!=sign(j)&&!immune&&closing>=2&&(from==i||from==j)){
    int to=from==i?j:i;
    if(to!=lastCarrier||!lock){
      game.pilots[from].charge=0;
      take(to,game.pilots[from].vel);
      lastCarrier=from;
      lock=150;
    }
  }
  Vec impulse=normal*minf(4,closing*.6f);
  a.vel=a.vel-impulse;b.vel=b.vel+impulse;
}
// The bots fly a reduced-order acceleration envelope. A set bit in the
// external mask replaces this controller with a host flight adapter.
void ai(int i,int chaser){
  Pilot& p=game.pilots[i];
  float side=sign(i);
  Vec goal={side*game.goalX,0,game.goalZ};
  Vec target;
  p.hold=0;
  if(game.owner==i){
    target=goal-Vec{side*8,0,0};
    Vec aim=goal-socket(p);
    float dist=length(aim);
    bool pressured=false;
    for(int k=0;k<6;k++)if(sign(k)!=side&&length(game.pilots[k].pos-p.pos)<9)pressured=true;
    if(!plannedCharge&&dist>30&&pressured&&p.caught>.25f){
      for(int j=0;j<6;j++){
        const Pilot& mate=game.pilots[j];
        if(sign(j)==side&&(mate.pos.x-p.pos.x)*side>6&&length(mate.pos-p.pos)<26
           &&length(mate.vel-p.vel)<14){
          receiver=j;
          break;
        }
      }
    }
    if(receiver>=0){
      const Pilot& mate=game.pilots[receiver];
      aim=mate.pos+limit(mate.vel*.65f,7)-socket(p);
      dist=length(aim);
    }
    if(!plannedCharge&&((dist<24&&p.pos.z>game.goalZ-9)||receiver>=0))
      plannedCharge=clamp((dist-4)/30,.25f,.9f);
    // Iterate on time to intercept. The ball loses speed to drag, while
    // a receiver can continue carrying its velocity into the catch.
    Vec offset=(receiver>=0?game.pilots[receiver].pos:goal)-socket(p);
    Vec lead=receiver>=0?game.pilots[receiver].vel:Vec{};
    float speed=12+26*plannedCharge;
    float t=dist/speed;
    for(int iter=0;iter<5;iter++){
      float travel=t/(1+.225f*t+.017f*t*t);
      aim=offset+lead*t-p.vel*(.65f*travel);
      aim.z+=1.4f*(t-travel)/.45f;
      t=clamp(t+(length(aim)-speed*travel)/speed,.075f,1.6f);
    }
    p.aim=unit(aim);
    p.hold=p.charge<plannedCharge;
  }else if(passTicks&&i==receiver){
    target=p.pos+p.vel;
  }else if(i==chaser){
    float lead=clamp(length(game.ball-p.pos)/20,0,1.4f);
    target=game.ball+game.velocity*(lead*.72f);
    if(game.owner>=0)target.z+=.82f;
    else target.z-=lead*lead*.55f;
  }else if(i%3==2){
    target={-side*(game.goalX-5),clamp(game.ball.y*.35f,-6,6),game.goalZ+clamp((game.ball.z-game.goalZ)*.35f,-4,4)};
  }else{
    target={clamp(game.ball.x+side*14,-35,35),side*(i%3==0?-12.f:12.f),clamp(game.ball.z+2,5,game.height-4)};
  }
  target.z=maxf(.85f,target.z);
  if(game.owner!=i)p.aim=unit(target-p.pos);
  Vec goalVel=limit((target-p.pos)*1.65f,13.f-2*p.load);
  if(kickoffAge<180)goalVel={};
  Vec accel=limit((goalVel-p.vel)*3.3f,9.f/(1+.12f*p.load));
  accel.z=clamp(accel.z,-9.8f,10.f);
  p.vel=p.vel+accel*dt;
  p.pos=p.pos+p.vel*dt;
}
}
RL Match* arena_reset(unsigned mask){
  game={};
  external=mask;
  game.length=120;game.width=70;game.height=60;
  game.goalX=game.length/2-10;game.goalZ=game.height/3;game.goalR=4.5f;
  game.lastGoal=game.winner=-1;
  game.remaining=300;
  kickoff();
  return &game;
}
RL void arena_recover(int slot){
  if(slot<0||slot>=6||game.restart||game.winner>=0)return;
  if(game.owner==slot){game.owner=-1;thrower=slot;lock=100;}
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
    int chaser=-1;
    float best=1e6f;
    if(game.owner<0||sign(int(game.owner))!=sign(team)){
      for(int k=team;k<team+3;k++)if(bot(k)){
        float d=length(game.ball-game.pilots[k].pos);
        if(d<best){best=d;chaser=k;}
      }
    }
    for(int i=team;i<team+3;i++){
      Pilot& p=game.pilots[i];
      p.caught+=dt;
      float desired=i==game.owner?1+p.shock*maxf(0,1-p.caught)*1.6f:0;
      p.load+=clamp(desired-p.load,-dt*12,dt*16);
      if(bot(i))ai(i,chaser);
      bounds(p.pos,p.vel,.42f,.38f);
    }
  }
  for(int i=0;i<6;i++)for(int j=i+1;j<6;j++)contact(i,j);
  ballStep();
  for(int i=0;i<6;i++)previous[i]=game.pilots[i].pos;
  if(game.tick>=duration&&game.blue!=game.orange)game.winner=game.blue>game.orange?0:1;
}
RL void arena_forecast(int slot,float seconds,Vec* out){
  if(!out||slot<0||slot>=6)return;
  auto& p=game.pilots[slot];
  Vec pos=socket(p),v=launch(p);
  for(int i=0;i<int(clamp(seconds,0,3)*250);i++)drift(pos,v,dt);
  *out=pos;
}
RL Vec* arena_preview(int slot,float seconds){
  static Vec result;
  arena_forecast(slot,seconds,&result);
  return &result;
}
