#include <math.h>
/* P: camera space x right, y up, z depth (n x 3); f focal in pixels */
void ras(const double*P,const int*T,int nt,int w,int h,double f,float*zb,int*id,float*ba){
 for(int t=0;t<nt;t++){ const double*a=P+3*T[3*t],*b=P+3*T[3*t+1],*c=P+3*T[3*t+2]; if(a[2]<.05||b[2]<.05||c[2]<.05)continue;
  double X[3]={a[0]/a[2]*f+w*.5,b[0]/b[2]*f+w*.5,c[0]/c[2]*f+w*.5},Y[3]={h*.5-a[1]/a[2]*f,h*.5-b[1]/b[2]*f,h*.5-c[1]/c[2]*f},I[3]={1/a[2],1/b[2],1/c[2]};
  double A=(X[1]-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(Y[1]-Y[0]); if(fabs(A)<1e-12)continue;
  int x0=floor(fmin(X[0],fmin(X[1],X[2]))),x1=ceil(fmax(X[0],fmax(X[1],X[2]))),y0=floor(fmin(Y[0],fmin(Y[1],Y[2]))),y1=ceil(fmax(Y[0],fmax(Y[1],Y[2]))); if(x0<0)x0=0;if(y0<0)y0=0;if(x1>w-1)x1=w-1;if(y1>h-1)y1=h-1;
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){ double px=x+.5,py=y+.5; double u=((X[1]-px)*(Y[2]-py)-(X[2]-px)*(Y[1]-py))/A,v=((X[2]-px)*(Y[0]-py)-(X[0]-px)*(Y[2]-py))/A,q=1-u-v; if(u<-1e-9||v<-1e-9||q<-1e-9)continue; double i=u*I[0]+v*I[1]+q*I[2]; int k=y*w+x; if(i>zb[k]){zb[k]=i;id[k]=t;ba[2*k]=u*I[0]/i;ba[2*k+1]=v*I[1]/i;} } } }
