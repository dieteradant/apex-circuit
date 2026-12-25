"""mont.py out.png scale file... : several sheets side by side, small, for looking"""
import sys; from PIL import Image
o, k, *f = sys.argv[1:]; k = float(k); I = [Image.open(q).convert('RGB') for q in f]; I = [i.resize((int(i.width*k), int(i.height*k)), 3) for i in I]; W = sum(i.width for i in I); H = max(i.height for i in I); c = Image.new('RGB', (W, H), '#f6f5f1'); x = 0
for i in I: c.paste(i, (x, 0)); x += i.width
c.save(o)
