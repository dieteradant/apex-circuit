#include <math.h>
/* triangle number and weights for every texel centre; uv in texels */
void fill(const double*U,const int*T,int nt,int w,int*id,float*ba){
 for(int t=0;t<nt;t++){ const double*a=U+2*T[3*t],*b=U+2*T[3*t+1],*c=U+2*T[3*t+2]; double A=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]); if(fabs(A)<1e-7)continue;
  int x0=floor(fmin(a[0],fmin(b[0],c[0]))-.5),x1=ceil(fmax(a[0],fmax(b[0],c[0]))),y0=floor(fmin(a[1],fmin(b[1],c[1]))-.5),y1=ceil(fmax(a[1],fmax(b[1],c[1]))); if(x0<0)x0=0;if(y0<0)y0=0;if(x1>w-1)x1=w-1;if(y1>w-1)y1=w-1;
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){ double px=x+.5,py=y+.5,u=((b[0]-px)*(c[1]-py)-(c[0]-px)*(b[1]-py))/A,v=((c[0]-px)*(a[1]-py)-(a[0]-px)*(c[1]-py))/A,q=1-u-v; if(u<-1e-6||v<-1e-6||q<-1e-6)continue; int k=y*w+x; id[k]=t; ba[2*k]=u; ba[2*k+1]=v; } } }
/* spread the filled texels outwards n steps: src gets the nearest filled neighbour's index */
void grow(int*src,int w,int n,int*tmp){ for(int s=0;s<n;s++){ int m=0; for(int y=0;y<w;y++)for(int x=0;x<w;x++){ int k=y*w+x; if(src[k]>=0)continue; int g=-1; if(x&&src[k-1]>=0)g=src[k-1]; else if(x<w-1&&src[k+1]>=0)g=src[k+1]; else if(y&&src[k-w]>=0)g=src[k-w]; else if(y<w-1&&src[k+w]>=0)g=src[k+w]; if(g>=0){tmp[2*m]=k;tmp[2*m+1]=g;m++;} } for(int i=0;i<m;i++)src[tmp[2*i]]=tmp[2*i+1]; if(!m)break; } }
