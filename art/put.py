import os
from PIL import Image
P='/home/claude/terminal/public/'
def jpg(src,alt,out,size=None,q=84):
    s=src if os.path.exists(src) else alt; i=Image.open(s).convert('RGB'); 
    if size: i=i.resize(size,Image.LANCZOS)
    i.save(P+out,quality=q,progressive=True,optimize=True,subsampling=0 if q>85 else 2); print(out,s,os.path.getsize(P+out)//1024,'KB')
jpg('f_hero.png','a.png','street.jpg',(2880,640) if os.path.exists('f_hero.png') else (2880,600),82); jpg('f_phone.png','d.png','street-phone.jpg',(1200,560)); jpg('f_wait.png','d.png','wait.jpg',(1280,860)); jpg('f_back.png','c.png','back.jpg',(1280,860)); jpg('f_bond.png','b.png','bond.jpg',(1280,860))
def cut(src,alt,out,n):
    s=src if os.path.exists(src) else alt
    if not os.path.exists(s): s='i1.png'
    i=Image.open(s).convert('RGBA'); b=i.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox(); i=i.crop(b); m=int(max(i.size)*1.04); o=Image.new('RGBA',(m,m)); o.paste(i,((m-i.width)//2,(m-i.height)//2)); o.resize((n,n),Image.LANCZOS).save(P+out,optimize=True); print(out,s)
cut('f_icon.png','i1.png','chair.png',120); cut('f_fold.png','i1.png','folded.png',300)
Image.open(P+'chair.png').save('/home/claude/terminal/app/icon.png')
i=Image.open(P+'wait.jpg'); i.crop((0,120,1280,792)).resize((1200,630),Image.LANCZOS).save('/home/claude/terminal/app/opengraph-image.jpg',quality=84)
