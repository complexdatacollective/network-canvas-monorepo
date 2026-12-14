"""Create an empty development project with the module enabled, for the
protocol editor's tests.

    python3 -I scripts/setup_architect.py <state-dir> --title "NC editor – demo"
        [--protocol <file.netcanvas>]

No dictionary and no host instrument: the protocol editor makes them. With
--protocol, the file is uploaded as the project's interview protocol (the
module's upload-protocol API action), and the editor starts from it.
The project's API token and ids are written to <state-dir>/project.json.
Test-only local instance: credentials come from the local REDCap's .env
($REDCAP_LOCAL_DIR, by default ~/Projects/redcap-local).
"""
import argparse
import json
import os
import subprocess
import urllib.parse
import urllib.error
import urllib.request
import uuid

REDCAP = os.environ.get('REDCAP_LOCAL_DIR', os.path.expanduser('~/Projects/redcap-local'))
API = 'http://localhost:8090/redcap/api/'


def env():
    out = {}
    for line in open(os.path.join(REDCAP, '.env')):
        if '=' in line and not line.startswith('#'):
            k, v = line.strip().split('=', 1)
            out[k] = v.strip('"\'')
    return out


ENV = env()


def call(token, **params):
    params = {k: (json.dumps(v) if isinstance(v, (list, dict)) else str(v)) for k, v in params.items()}
    params['token'] = token
    with urllib.request.urlopen(urllib.request.Request(API, data=urllib.parse.urlencode(params).encode())) as r:
        return r.read().decode()


def upload(token, path):
    boundary = uuid.uuid4().hex
    params = {'content': 'externalModule', 'prefix': 'network_canvas', 'action': 'upload-protocol',
              'format': 'json', 'returnFormat': 'json', 'token': token}
    parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in params.items()]
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="protocol"; filename="{os.path.basename(path)}"\r\n'
        'Content-Type: application/octet-stream\r\n\r\n'.encode() + open(path, 'rb').read() + b'\r\n'
    )
    parts.append(f'--{boundary}--\r\n'.encode())
    req = urllib.request.Request(API, data=b''.join(parts), headers={'Content-Type': f'multipart/form-data; boundary={boundary}'})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def sql(statement):
    r = subprocess.run(
        ['docker', 'compose', 'exec', '-T', 'db', 'mysql', '-uroot', f'-p{ENV["MYSQL_ROOT_PASSWORD"]}', ENV['MYSQL_DATABASE'], '-N', '-e', statement],
        cwd=REDCAP, capture_output=True, text=True,
    )
    if r.returncode != 0:
        raise RuntimeError(r.stderr)
    return r.stdout.strip()


ap = argparse.ArgumentParser()
ap.add_argument('state')
ap.add_argument('--title', default='NC editor – demo')
ap.add_argument('--protocol', help='a .netcanvas file to upload as the interview protocol')
a = ap.parse_args()
os.makedirs(a.state, exist_ok=True)
token = call(ENV['REDCAP_SUPER_API_TOKEN'], content='project', format='json',
             data=[{'project_title': a.title, 'purpose': 0}])
assert len(token) == 32, token
pid = int(json.loads(call(token, content='project', format='json'))['project_id'])
event_id = int(sql(f'select e.event_id from redcap_events_metadata e join redcap_events_arms a on a.arm_id = e.arm_id where a.project_id = {pid} limit 1'))
mid = sql("select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'")
sql(f"insert into redcap_external_module_settings (external_module_id, project_id, `key`, type, value) values ({mid}, {pid}, 'enabled', 'boolean', 'true')")
if a.protocol:
    status, body = upload(token, a.protocol)
    assert status == 200, (status, body)
    print('protocol upload', status, body)
state_file = os.path.join(a.state, 'project.json')
json.dump({'pid': pid, 'token': token, 'event_id': event_id, 'title': a.title}, open(state_file, 'w'), indent=1)
os.chmod(state_file, 0o600)
print('project', pid, 'event', event_id, 'state', state_file)
