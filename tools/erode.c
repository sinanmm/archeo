// ARKHEO — hydraulic erosion bake.
// Stage 1: stream-power fluvial incision (implicit, Braun & Willett) on a tectonic uplift field.
// Stage 2: droplet hydraulic erosion + thermal relaxation at full resolution.
// Outputs 16-bit rasters: raw.u16 (un-eroded), height.u16, and 8-bit maps: flow, sediment, wear.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
#define WORLD 12000.0f
typedef struct {float h; int i;} Node;
static uint32_t rs=1234567u; static float rnd(){rs^=rs<<13;rs^=rs>>17;rs^=rs<<5;return (rs&0xffffff)/16777216.0f;}
static float hash2(int x,int y,int s){uint32_t h=x*374761393u+y*668265263u+s*2246822519u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (h&0xffffff)/8388608.0f-1.0f;}
static float vn(float x,float y,int s){int ix=floorf(x),iy=floorf(y);float fx=x-ix,fy=y-iy;fx=fx*fx*fx*(fx*(fx*6-15)+10);fy=fy*fy*fy*(fy*(fy*6-15)+10);
 float a=hash2(ix,iy,s),b=hash2(ix+1,iy,s),c=hash2(ix,iy+1,s),d=hash2(ix+1,iy+1,s);return (a+(b-a)*fx)+((c+(d-c)*fx)-(a+(b-a)*fx))*fy;}
static float fbm(float x,float y,int o,int s){float a=.5f,r=0;for(int i=0;i<o;i++){r+=a*vn(x,y,s+i);float t=x*.8f-y*.6f;y=(x*.6f+y*.8f)*2.03f;x=t*2.03f;a*=.5f;}return r;}
static float ridged(float x,float y,int o,int s){float a=.55f,r=0,w=1;for(int i=0;i<o;i++){float n=1-fabsf(vn(x,y,s+i));n*=n;n*=w;w=fminf(1,fmaxf(0,n*1.6f));r+=n*a;float t=x*.8f-y*.6f;y=(x*.6f+y*.8f)*2.1f;x=t*2.1f;a*=.5f;}return r;}
static float ss(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
// valley centreline x as a function of z (metres)
static float river(float z){return 520*sinf(z*.00072f+.4f)+230*sinf(z*.0017f+1.3f);}
static void base(int N,float*h,float*U){for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=((i+.5f)/N-.5f)*WORLD,z=((j+.5f)/N-.5f)*WORLD;
  float wx=x+420*fbm(x*.0006f,z*.0006f,4,11),wz=z+420*fbm(x*.0006f+9,z*.0006f,4,31);
  float d=fabsf(wx-river(z)); float side=ss(180,3300,d);
  float R=ridged(wx*.00042f+3.1f,wz*.00042f+1.7f,5,77);
  float far=ss(2500,6000,-z)*.35f;
  float up=(.06f+.94f*side)*(.35f+.95f*R)*(1-.45f*far);
  // twin headlands framing the sunset
  up+=.30f*expf(-((x+1700)*(x+1700)+(z+2300)*(z+2300))/(2*620.f*620.f));
  up+=.26f*expf(-((x-2350)*(x-2350)+(z+3500)*(z+3500))/(2*700.f*700.f));
  U[j*N+i]=up; h[j*N+i]=up*900+60*fbm(x*.002f,z*.002f,6,5)*side-70*(1-side);}}
// ---------------- stream power
static Node*heap;static int hn;static void push(float h,int i){int c=hn++;while(c){int p=(c-1)/2;if(heap[p].h<=h)break;heap[c]=heap[p];c=p;}heap[c].h=h;heap[c].i=i;}
static Node pop(){Node r=heap[0],l=heap[--hn];int c=0;for(;;){int k=2*c+1;if(k>=hn)break;if(k+1<hn&&heap[k+1].h<heap[k].h)k++;if(heap[k].h>=l.h)break;heap[c]=heap[k];c=k;}heap[c]=l;return r;}
static int isRiver(int i,int N){float x=((i%N+.5f)/N-.5f)*WORLD,z=((i/N+.5f)/N-.5f)*WORLD;float wx=x+420*fbm(x*.0006f,z*.0006f,4,11),wd=210+130*sinf(z*.0011f+2.f)+90*fbm(x*.0016f,z*.0016f,3,8);return fabsf(wx-river(z))<wd;}
static void fluvial(int N,float*h,const float*U,int iters,float dt,float K,float up,float*A){int M=N*N;float dx=WORLD/N;int*rec=malloc(M*4),*ord=malloc(M*4);char*vis=malloc(M);float*w=malloc(M*4);heap=malloc((M+8)*sizeof(Node));char*rv=malloc(M);for(int i=0;i<M;i++){rv[i]=isRiver(i,N);if(rv[i])h[i]=-32;else h[i]=h[i]*.12f+14*hash2(i%N,i/N,3)+6;}
 static const int ox[8]={1,1,0,-1,-1,-1,0,1},oy[8]={0,1,1,1,0,-1,-1,-1};
 for(int it=0;it<iters;it++){for(int i=0;i<M;i++){float z=((i/N+.5f)/N-.5f)*WORLD;if(!rv[i])h[i]+=dt*up*U[i];(void)z;}
  hn=0;memset(vis,0,M);int n=0;for(int i=0;i<N;i++){int e[4]={i,(N-1)*N+i,i*N,i*N+N-1};for(int k=0;k<4;k++)if(!vis[e[k]]){vis[e[k]]=1;rec[e[k]]=e[k];push(h[e[k]],e[k]);}}
  for(int i=0;i<M;i++)if(rv[i]&&!vis[i]){vis[i]=1;rec[i]=i;push(h[i],i);}
  while(hn){Node q=pop();int c=q.i;ord[n++]=c;int x=c%N,y=c/N;for(int k=0;k<8;k++){int X=x+ox[k],Y=y+oy[k];if(X<0||Y<0||X>=N||Y>=N)continue;int d=Y*N+X;if(vis[d])continue;vis[d]=1;rec[d]=c;w[d]=h[d];if(h[d]<q.h+.02f){h[d]=q.h+.02f;w[d]=h[d];}push(w[d],d);}}
  for(int i=0;i<M;i++)A[i]=dx*dx;
  /* steepest receiver among already-ordered neighbours */
  for(int k=n-1;k>=0;k--){int c=ord[k];if(rec[c]!=c)A[rec[c]]+=A[c];}
  for(int k=0;k<n;k++){int c=ord[k],r=rec[c];if(r==c)continue;int dxi=abs(c%N-r%N)+abs(c/N-r/N);float L=dx*(dxi>1?1.4142f:1);float F=K*dt*powf(A[c],.46f)/L;if(h[c]>h[r])h[c]=(h[c]+F*h[r])/(1+F);}
  /* hillslope diffusion / thermal */
  float t=tanf(36*M_PI/180)*dx;for(int y=1;y<N-1;y++)for(int x=1;x<N-1;x++){int c=y*N+x;float m=0;int b=-1;for(int k=0;k<8;k++){float dd=(h[c]-h[c+oy[k]*N+ox[k]])/((k&1)?1.4142f:1);if(dd>m){m=dd;b=k;}}if(m>t&&b>=0){float q=.25f*(m-t);h[c]-=q;h[c+oy[b]*N+ox[b]]+=q;}}
 }free(rec);free(ord);free(vis);free(w);free(heap);}
static void up2(int N,const float*a,int M,float*b){for(int j=0;j<M;j++)for(int i=0;i<M;i++){float x=(i+.5f)*N/M-.5f,y=(j+.5f)*N/M-.5f;int ix=floorf(x),iy=floorf(y);float fx=x-ix,fy=y-iy;float cx[4]={(1-fx)*(1-fx)*(1-fx)/6,(3*fx*fx*fx-6*fx*fx+4)/6,(-3*fx*fx*fx+3*fx*fx+3*fx+1)/6,fx*fx*fx/6},cy[4]={(1-fy)*(1-fy)*(1-fy)/6,(3*fy*fy*fy-6*fy*fy+4)/6,(-3*fy*fy*fy+3*fy*fy+3*fy+1)/6,fy*fy*fy/6};float s=0;for(int v=0;v<4;v++)for(int u=0;u<4;u++){int X=ix+u-1,Y=iy+v-1;X=X<0?0:X>=N?N-1:X;Y=Y<0?0:Y>=N?N-1:Y;s+=cx[u]*cy[v]*a[Y*N+X];}b[j*M+i]=s;}}
// ---------------- droplets
static void droplets(int N,float*h,int count,float*flow,float*sed,float*wear){float cell=WORLD/N;const int R=3;static float bw[49];float sw=0;for(int y=-R;y<=R;y++)for(int x=-R;x<=R;x++){float d=fmaxf(0,R-sqrtf(x*x+y*y));bw[(y+R)*7+x+R]=d;sw+=d;}for(int i=0;i<49;i++)bw[i]/=sw;
 for(int n=0;n<count;n++){float x=4+rnd()*(N-9),y=4+rnd()*(N-9),dx=0,dy=0,v=1,w=1,s=0;for(int st=0;st<90;st++){int ix=x,iy=y;float fx=x-ix,fy=y-iy;int c=iy*N+ix;float a=h[c],b=h[c+1],d=h[c+N],e=h[c+N+1];float gx=((b-a)*(1-fy)+(e-d)*fy)/cell,gy=((d-a)*(1-fx)+(e-b)*fx)/cell;float H=a*(1-fx)*(1-fy)+b*fx*(1-fy)+d*(1-fx)*fy+e*fx*fy;
  dx=dx*.12f-gx*.88f;dy=dy*.12f-gy*.88f;float l=sqrtf(dx*dx+dy*dy);if(l<1e-6f)break;dx/=l;dy/=l;float X=x+dx,Y=y+dy;if(X<4||Y<4||X>=N-5||Y>=N-5)break;int jx=X,jy=Y;float gx2=X-jx,gy2=Y-jy;int c2=jy*N+jx;float H2=h[c2]*(1-gx2)*(1-gy2)+h[c2+1]*gx2*(1-gy2)+h[c2+N]*(1-gx2)*gy2+h[c2+N+1]*gx2*gy2;float dh=H2-H;
  float cap=fmaxf(-dh/cell,.012f)*v*w*7.f;flow[c]+=w;
  if(s>cap||dh>0){float q=dh>0?fminf(dh,s):(s-cap)*.28f;s-=q;h[c]+=q*(1-fx)*(1-fy);h[c+1]+=q*fx*(1-fy);h[c+N]+=q*(1-fx)*fy;h[c+N+1]+=q*fx*fy;sed[c]+=q;}
  else{float q=fminf((cap-s)*.32f,-dh);for(int j=-R;j<=R;j++)for(int i=-R;i<=R;i++){float k=bw[(j+R)*7+i+R];h[(iy+j)*N+ix+i]-=q*k;}s+=q;wear[c]+=q;}
  v=sqrtf(fmaxf(.01f,v*v-dh*.12f));if(v>6)v=6;w*=.982f;x=X;y=Y;if(H2<-6)break;}}}
static void dump8(const char*f,const float*a,int M,float k,int lg){float*t=malloc(M*4);uint8_t*b=malloc(M);for(int i=0;i<M;i++)t[i]=lg?logf(1+a[i]*k):a[i]*k;float mx=0;for(int i=0;i<M;i++)if(t[i]>mx)mx=t[i];if(!lg)mx=1;for(int i=0;i<M;i++)b[i]=(uint8_t)(255*fminf(1,t[i]/mx));FILE*o=fopen(f,"wb");fwrite(b,1,M,o);fclose(o);free(t);free(b);}
static void dumpf(const char*f,const float*a,int M){FILE*o=fopen(f,"wb");fwrite(a,4,M,o);fclose(o);}
int main(int c,char**v){const char*d=v[1];char p[512];int L=512,N=1024;float*h0=malloc(L*L*4),*U=malloc(L*L*4),*A=malloc(L*L*4);base(L,h0,U);
 float*H=malloc(N*N*4),*raw=malloc(N*N*4),*tU=malloc(N*N*4);base(N,raw,tU);snprintf(p,512,"%s/raw.f32",d);dumpf(p,raw,N*N);
 fluvial(L,h0,U,220,1.f,.046f,6.4f,A);up2(L,h0,N,H);float*A2=malloc(N*N*4);up2(L,A,N,A2);
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){float x=((i+.5f)/N-.5f)*WORLD,z=((j+.5f)/N-.5f)*WORLD;float hh=H[j*N+i];H[j*N+i]+=ss(0,160,hh)*(9*fbm(x*.006f,z*.006f,5,91)+12*ridged(x*.004f,z*.004f,4,12));}
 float*fl=calloc(N*N,4),*se=calloc(N*N,4),*we=calloc(N*N,4);droplets(N,H,1600000,fl,se,we);
 snprintf(p,512,"%s/height.f32",d);dumpf(p,H,N*N);snprintf(p,512,"%s/area.f32",d);dumpf(p,A2,N*N);snprintf(p,512,"%s/flow.f32",d);dumpf(p,fl,N*N);snprintf(p,512,"%s/sed.f32",d);dumpf(p,se,N*N);snprintf(p,512,"%s/wear.f32",d);dumpf(p,we,N*N);return 0;}
