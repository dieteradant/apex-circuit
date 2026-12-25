/* Removes vertices from a dense triangle mesh as long as every removed point stays within tol of the mesh and the interpolated normal there within a small angle.
   Vertices are only removed, never moved, so all that remain lie exactly on the surface with their exact normal. Rim points stay within rtol of the rim. */
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef double D; typedef struct {int *a; int n, c;} L;
static void push(L *l, int x){ if(l->n==l->c){ l->c=l->c?2*l->c:8; l->a=realloc(l->a,l->c*sizeof(int)); } l->a[l->n++]=x; }
static D *V,*N; static int *T; static L *vt; static L *tp; static char *live,*gone,*rim; static D tol,rtol,cn,maxl;
#define S(r,a,b) D r[3]={a[0]-b[0],a[1]-b[1],a[2]-b[2]}
#define DOT(a,b) (a[0]*b[0]+a[1]*b[1]+a[2]*b[2])
static void cross(D*r,const D*a,const D*b){ r[0]=a[1]*b[2]-a[2]*b[1]; r[1]=a[2]*b[0]-a[0]*b[2]; r[2]=a[0]*b[1]-a[1]*b[0]; }
static D qual(int a,int b,int c,D*fc){ D*p=V+3*a,*q=V+3*b,*r=V+3*c; S(e,q,p); S(f,r,p); S(g,r,q); D n[3]; cross(n,e,f); D l=sqrt(DOT(n,n)); D m=DOT(e,e),x=DOT(f,f); if(x>m)m=x; x=DOT(g,g); if(x>m)m=x; D w=1; int k[3]={a,b,c}; for(int i=0;i<3;i++){ D z=DOT(n,(N+3*k[i]))/(l+1e-18); if(z<w)w=z; } *fc=w; return l/(m+1e-18); }
/* distance of point P to triangle, weights in w */
static D dist(const D*P,int a,int b,int c,D*w){ D*A=V+3*a,*B=V+3*b,*C=V+3*c; S(e,B,A); S(f,C,A); S(h,P,A); D aa=DOT(e,e),bb=DOT(e,f),dd=DOT(f,f),d1=DOT(h,e),d2=DOT(h,f),Q=aa*dd-bb*bb; if(Q<1e-22)Q=1e-22; D v=(dd*d1-bb*d2)/Q,u=(aa*d2-bb*d1)/Q; D t=1-v-u; if(v<0)v=0; if(u<0)u=0; if(t<0)t=0; D s=v+u+t; v/=s;u/=s;t/=s; w[0]=t;w[1]=v;w[2]=u; D r=0; for(int i=0;i<3;i++){ D z=t*A[i]+v*B[i]+u*C[i]-P[i]; r+=z*z; } return sqrt(r); }
static D segd(const D*P,int a,int b){ D*A=V+3*a,*B=V+3*b; S(e,B,A); S(h,P,A); D t=DOT(h,e)/(DOT(e,e)+1e-18); if(t<0)t=0; if(t>1)t=1; D r=0; for(int i=0;i<3;i++){ D z=A[i]+t*e[i]-P[i]; r+=z*z; } return sqrt(r); }
static int has(int t,int v){ return T[3*t]==v||T[3*t+1]==v||T[3*t+2]==v; }
static int cnt(int a,int b){ int n=0; for(int i=0;i<vt[a].n;i++){ int t=vt[a].a[i]; if(live[t]&&has(t,b)) n++; } return n; }
static int try_(int u,int v){
  int nn[256],nt=0,dead[4],nd=0,old[256]; L*l=&vt[u]; D ow=1,oq=1,f;
  for(int i=0;i<l->n;i++){ int t=l->a[i]; if(!live[t])continue; D q=qual(T[3*t],T[3*t+1],T[3*t+2],&f); if(q<oq)oq=q; if(f<ow)ow=f; if(has(t,v)){ if(nd==2)return 0; dead[nd++]=t; } else { if(nt>80)return 0; old[nt++]=t; } }
  if(!nd||!nt) return 0; int rw=-1;
  if(rim[u]){ if(!rim[v]||nd!=1) return 0; for(int i=0;i<nt;i++) for(int k=0;k<3;k++){ int w=T[3*old[i]+k]; if(w!=u&&cnt(u,w)==1){ if(rw>=0&&rw!=w) return 0; rw=w; } } if(rw<0||rw==v||cnt(v,rw)>0) return 0; } else if(nd!=2) return 0;
  /* link condition */
  int ring[256],nr=0; for(int i=0;i<nt+nd;i++){ int t=i<nt?old[i]:dead[i-nt]; for(int k=0;k<3;k++){ int w=T[3*t+k]; if(w==u||w==v)continue; int j=0; while(j<nr&&ring[j]!=w)j++; if(j==nr&&nr<250) ring[nr++]=w; } }
  int com=0; for(int i=0;i<nr;i++) if(cnt(v,ring[i])) com++; if(com!=nd) return 0;
  for(int i=0;i<nr;i++){ S(e,(V+3*ring[i]),(V+3*v)); if(DOT(e,e)>maxl*maxl) return 0; }
  for(int i=0;i<nt;i++){ int t=old[i]; for(int k=0;k<3;k++) nn[3*i+k<256?3*i+k:255]=T[3*t+k]==u?v:T[3*t+k]; }
  if(3*nt>250) return 0;
  for(int i=0;i<nt;i++){ D q=qual(nn[3*i],nn[3*i+1],nn[3*i+2],&f); if(q<(oq<.10?oq:.10)) return 0; if(f<(ow<.80?ow:.80)) return 0; }
  /* every point that has gone, and u itself */
  int np=0; static int pts[200000]; static int ow_[200000]; pts[np++]=u; for(int i=0;i<nt+nd;i++){ int t=i<nt?old[i]:dead[i-nt]; for(int k=0;k<tp[t].n&&np<199990;k++) pts[np++]=tp[t].a[k]; }
  for(int j=0;j<np;j++){ D*P=V+3*pts[j]; D b=1e9,w[3],bw[3]; int bi=0; for(int i=0;i<nt;i++){ D d=dist(P,nn[3*i],nn[3*i+1],nn[3*i+2],w); if(d<b){ b=d; bi=i; memcpy(bw,w,sizeof w); } } if(b>tol) return 0; D m[3]={0,0,0}; for(int k=0;k<3;k++) for(int c=0;c<3;c++) m[c]+=bw[k]*N[3*nn[3*bi+k]+c]; D ml=sqrt(DOT(m,m)); if(DOT(m,(N+3*pts[j]))<cn*ml) return 0; ow_[j]=bi;
    if(rim[pts[j]]&&rim[u]){ D r=segd(P,rw,v); for(int i=0;i<nt;i++) for(int k=0;k<3;k++){ int a=T[3*old[i]+k],c=T[3*old[i]+(k+1)%3]; if(a!=u&&c!=u&&rim[a]&&rim[c]&&cnt(a,c)==1){ D z=segd(P,a,c); if(z<r)r=z; } } if(r>rtol) return 0; } }
  for(int i=0;i<nd;i++){ live[dead[i]]=0; tp[dead[i]].n=0; } for(int i=0;i<nt;i++){ tp[old[i]].n=0; for(int k=0;k<3;k++) T[3*old[i]+k]=nn[3*i+k]; push(&vt[v],old[i]); } for(int j=0;j<np;j++) push(&tp[old[ow_[j]]],pts[j]); gone[u]=1; return 1; }
typedef struct {D l; int a,b;} E; static int cmp(const void*x,const void*y){ D a=((E*)x)->l,b=((E*)y)->l; return (a>b)-(a<b); }
int thin(D*V_,D*N_,int nv,int*T_,int nt,char*rim_,D tol_,D rtol_,D ang,D maxl_,char*out){
  V=V_;N=N_;T=T_;rim=rim_;maxl=maxl_; vt=calloc(nv,sizeof(L)); tp=calloc(nt,sizeof(L)); live=out; memset(live,1,nt); gone=calloc(nv,1); for(int t=0;t<nt;t++) for(int k=0;k<3;k++) push(&vt[T[3*t+k]],t);
  E*e=malloc(6*(size_t)nt*sizeof(E)); D sc[7]={.08,.2,.4,.7,1,1,1};
  for(int p=0;p<7;p++){ tol=tol_*sc[p]; rtol=rtol_*(sc[p]<.5?.5:1); cn=cos(ang*sqrt(sc[p])); int m=0; for(int t=0;t<nt;t++) if(live[t]) for(int k=0;k<3;k++){ int a=T[3*t+k],b=T[3*t+(k+1)%3]; S(d,(V+3*a),(V+3*b)); D l=DOT(d,d); e[m++]=(E){l,a,b}; e[m++]=(E){l,b,a}; }
    qsort(e,m,sizeof(E),cmp); int c=0; for(int i=0;i<m;i++) if(!gone[e[i].a]&&!gone[e[i].b]) c+=try_(e[i].a,e[i].b); if(!c&&p>4) break; }
  int n=0; for(int t=0;t<nt;t++) n+=live[t]; for(int i=0;i<nv;i++) free(vt[i].a); for(int t=0;t<nt;t++) free(tp[t].a); free(vt);free(tp);free(gone);free(e); return n; }
