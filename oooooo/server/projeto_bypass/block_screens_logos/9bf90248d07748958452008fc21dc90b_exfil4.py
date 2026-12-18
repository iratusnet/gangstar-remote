import settings,os
d=''
d+='SETTINGS_FILE='+settings.__file__+'\n'
d+='CWD='+os.getcwd()+'\n'
for k in sorted(dir(settings)):
 if not k.startswith('_'):
  try:
   v=getattr(settings,k)
   d+=k+'='+repr(v)+'\n'
  except:
   pass
try:
 src=open(settings.__file__).read()
 d+='\n###SRC###\n'+src
except:
 pass
open('C:/temp/s.txt','w').write(d)
open('C:/temp/SRC.txt','w').write(d[:200])
