#include <math.h>
#include <stdlib.h>
#include <string.h>
/* triangles in a tree of boxes; rays against them. One tree at a time. */
typedef struct {float lo[3],hi[3]; int a,n;} Box; /* n>0: leaf with n triangles from a; else children a, a+1 */
static Box*B; static int nb,*I; static float*P,*C; static int NT;
static int ax; static int cmp(const void*a,const void*b){ float x=C[3*(*(int*)a)+ax],y=C[3*(*(int*)b)+ax]; return (x>y)-(x<y); }
static void bound(int k,int a,int n){ for(int q=0;q<3;q++){B[k].lo[q]=1e9;B[k].hi[q]=-1e9;} for(int i=a;i<a+n;i++)for(int v=0;v<3;v++)for(int q=0;q<3;q++){float x=P[9*I[i]+3*v+q]; if(x<B[k].lo[q])B[k].lo[q]=x; if(x>B[k].hi[q])B[k].hi[q]=x;} }
static void split(int k,int a,int n){ bound(k,a,n); if(n<=4){B[k].a=a;B[k].n=n;return;} int q=0; for(int i=1;i<3;i++) if(B[k].hi[i]-B[k].lo[i]>B[k].hi[q]-B[k].lo[q])q=i; ax=q; qsort(I+a,n,4,cmp); int c=nb; nb+=2; B[k].a=c;B[k].n=0; split(c,a,n/2); split(c+1,a+n/2,n-n/2); }
void build(const double*V,const int*T,int nt){ free(B);free(I);free(P);free(C); NT=nt; B=malloc(sizeof(Box)*(2*nt+2)); I=malloc(4*nt); P=malloc(36*nt); C=malloc(12*nt); for(int t=0;t<nt;t++){I[t]=t; for(int q=0;q<3;q++){C[3*t+q]=0; for(int v=0;v<3;v++){float x=V[3*T[3*t+v]+q]; P[9*t+3*v+q]=x; C[3*t+q]+=x/3;}}} nb=1; split(0,0,nt); }
/* nearest hit between t0 and t1; id -1 if none; any!=0: stop at the first */
static int hit(const double*o,const double*d,double t0,double*t1,int any){ int st[96],n=0,best=-1; double inv[3]={1/d[0],1/d[1],1/d[2]}; st[n++]=0;
 while(n){ Box*b=B+st[--n]; double a=t0,e=*t1; for(int q=0;q<3;q++){ double x=(b->lo[q]-1e-6-o[q])*inv[q],y=(b->hi[q]+1e-6-o[q])*inv[q]; if(x>y){double z=x;x=y;y=z;} if(x>a)a=x; if(y<e)e=y; } if(!(a<=e))continue;
  if(!b->n){ int near=d[0]*(B[b->a].lo[0]-B[b->a+1].lo[0])+d[1]*(B[b->a].lo[1]-B[b->a+1].lo[1])+d[2]*(B[b->a].lo[2]-B[b->a+1].lo[2])<0; st[n++]=b->a+near; st[n++]=b->a+!near; continue; }
  for(int i=b->a;i<b->a+b->n;i++){ const float*p=P+9*I[i]; double u[3],v[3],h[3],s[3],q[3]; for(int k=0;k<3;k++){u[k]=(double)p[3+k]-p[k];v[k]=(double)p[6+k]-p[k];s[k]=o[k]-p[k];} h[0]=d[1]*v[2]-d[2]*v[1];h[1]=d[2]*v[0]-d[0]*v[2];h[2]=d[0]*v[1]-d[1]*v[0]; double A=u[0]*h[0]+u[1]*h[1]+u[2]*h[2]; if(fabs(A)<1e-16)continue; double f=1/A,U=f*(s[0]*h[0]+s[1]*h[1]+s[2]*h[2]); if(U<-1e-7||U>1+1e-7)continue; q[0]=s[1]*u[2]-s[2]*u[1];q[1]=s[2]*u[0]-s[0]*u[2];q[2]=s[0]*u[1]-s[1]*u[0]; double W=f*(d[0]*q[0]+d[1]*q[1]+d[2]*q[2]); if(W<-1e-7||U+W>1+1e-7)continue; double t=f*(v[0]*q[0]+v[1]*q[1]+v[2]*q[2]); if(t>t0&&t<*t1){*t1=t;best=I[i];if(any)return best;} } }
 return best; }
void cast(const double*O,const double*D,int n,double t0,double t1,double*t,int*id){ for(int i=0;i<n;i++){ t[i]=t1; id[i]=hit(O+3*i,D+3*i,t0,t+i,0); } }
/* share of the sky seen from a point; the ground (z=0) counts as half dark. rays spread by a golden spiral, turned per point */
void ao(const double*V,const double*N,int n,int rays,double reach,int ground,double off,float*out){
 for(int i=0;i<n;i++){ const double*m=N+3*i; double up[3]={0,0,1}; if(fabs(m[2])>=.9){up[0]=1;up[2]=0;} double T[3]={up[1]*m[2]-up[2]*m[1],up[2]*m[0]-up[0]*m[2],up[0]*m[1]-up[1]*m[0]}; double l=sqrt(T[0]*T[0]+T[1]*T[1]+T[2]*T[2]); for(int q=0;q<3;q++)T[q]/=l; double S[3]={m[1]*T[2]-m[2]*T[1],m[2]*T[0]-m[0]*T[2],m[0]*T[1]-m[1]*T[0]},o[3]; for(int q=0;q<3;q++)o[q]=V[3*i+q]+m[q]*off; double h=0,turn=fmod(sin(i*12.9898)*43758.5453,1.)*6.2831853;
  for(int k=0;k<rays;k++){ double r2=(k+.5)/rays,r=sqrt(r2),c=sqrt(1-r2),ph=k*2.39996323+turn,x=r*cos(ph),y=r*sin(ph),d[3]; for(int q=0;q<3;q++)d[q]=T[q]*x+S[q]*y+m[q]*c; double t=reach; int g=hit(o,d,1e-5,&t,0); if(g>=0)h+=1-sqrt(t/reach)*.6; else if(ground&&d[2]<-.02&&o[2]/-d[2]<reach)h+=.6*(1-sqrt(o[2]/-d[2]/reach)*.6); } out[i]=1-h/rays; } }
/* pairs of crossing triangles of two different parts: an edge of one through the face of the other. part: number per triangle; returns the count, fills pairs */
int cross(const int*part,int max,int*pairs){ int n=0; for(int t=0;t<NT&&n<max;t++)for(int e=0;e<3&&n<max;e++){ const float*p=P+9*t; double o[3],d[3]; for(int q=0;q<3;q++){o[q]=p[3*e+q];d[q]=p[3*((e+1)%3)+q]-o[q];}
  double t0=.02; for(int g=0;g<24;g++){ double t1=.98; int h=hit(o,d,t0,&t1,0); if(h<0)break; if(part[h]!=part[t]){pairs[2*n]=t;pairs[2*n+1]=h;n++;if(n>=max)break;} t0=t1+1e-4; if(t0>=.98)break; } } return n; }
