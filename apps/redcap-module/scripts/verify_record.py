"""Print what REDCap holds for one record, through the API.

    python3 -I scripts/verify_record.py <state-dir> <record>
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

API = 'http://localhost:8090/redcap/api/'
state, record = sys.argv[1], sys.argv[2]
project = json.load(open(os.path.join(state, 'project.json')))
token = project['token']


def call(**params):
    params = {k: (json.dumps(v) if isinstance(v, (list, dict)) else str(v)) for k, v in params.items()}
    params['token'] = token
    req = urllib.request.Request(API, data=urllib.parse.urlencode(params).encode())
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


rows = json.loads(call(content='record', format='json', type='flat', records=record, exportSurveyFields='true')[1])
base = [r for r in rows if not r.get('redcap_repeat_instrument')][0]
print('== non-repeating row (non-empty values)')
for k, v in base.items():
    if v not in ('', '0') or k.endswith('_complete') or k.startswith('nc_'):
        if v != '':
            print(f'  {k} = {v[:90]!r}')
print('== repeat instances')
by_form = {}
for r in rows:
    f = r.get('redcap_repeat_instrument')
    if f:
        by_form.setdefault(f, []).append(r)
for f, rs in by_form.items():
    print(f'  {f}: {len(rs)} instances')
    for r in rs:
        vals = {k: v for k, v in r.items() if v not in ('',) and k not in ('record_id', 'redcap_repeat_instrument', 'redcap_survey_identifier') and not k.endswith('_timestamp')}
        # only keep fields of this form
        vals = {k: v for k, v in vals.items() if not k.startswith(('consent', 'followup', 'nc_', 'ego_', 'interview')) or k.startswith(f) or k == f + '_complete'}
        print('   ', json.dumps(vals, ensure_ascii=False)[:400])
for field in ['nc_network']:
    status, body = call(content='file', action='export', record=record, field=field)
    if status == 200:
        try:
            doc = json.loads(body)
        except ValueError:
            print(f'== {field}: {len(body)} bytes, not JSON')
            continue
        sess = doc.get('session') or doc.get('snapshot') or {}
        net = sess.get('network', {})
        print(f'== {field}: {len(body)} bytes; nodes={len(net.get("nodes", []))} edges={len(net.get("edges", []))} finish={doc.get("finish")} step={doc.get("step")}')
    else:
        print(f'== {field}: HTTP {status} {body[:120]!r}')
