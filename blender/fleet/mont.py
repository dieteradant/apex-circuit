import sys; from PIL import Image
o,cols,w,*f=sys.argv[1:]; cols=int(cols); w=int(w); im=[Image.open(x).convert('RGB') for x in f]; im=[i.resize((w,i.height*w//i.width),Image.LANCZOS) for i in im]; h=im[0].height; W=Image.new('RGB',(w*cols,h*-(-len(im)//cols)))
for i,x in enumerate(im): W.paste(x,((i%cols)*w,i//cols*h))
W.save(o,quality=88)
