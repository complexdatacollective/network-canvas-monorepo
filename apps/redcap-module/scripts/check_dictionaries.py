"""Import every generated dictionary in a folder into one throwaway project,
to check that REDCap accepts it and keeps every field name as generated.

    python3 -I scripts/check_dictionaries.py <dictionaries-dir>

Make the folder's <name>.json and <name>.repeating.json files with
host/scripts/gen-dictionary.mjs <protocol.netcanvas> --json <dir>/<name>.json
--repeating <dir>/<name>.repeating.json (for example, for each protocol in
apps/networkcanvas.com/public/protocols/protocol-gallery).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util

spec = importlib.util.spec_from_file_location('setup', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'setup_demo.py'))
src = open(spec.origin).read().replace('\nmain()\n', '\n')
ns = {'__file__': spec.origin}
exec(compile(src, spec.origin, 'exec'), ns)
call, ENV, F = ns['call'], ns['ENV'], ns['F']

d = sys.argv[1]
status, token = call(ENV['REDCAP_SUPER_API_TOKEN'], content='project', format='json',
                     data=[{'project_title': 'NC prototype – dictionary check', 'purpose': 0}])
assert status == 200, token
for f in sorted(os.listdir(d)):
    if not f.endswith('.json') or f.endswith('.repeating.json'):
        continue
    rows = json.load(open(os.path.join(d, f)))
    meta = [F('record_id', 'interview', 'text', 'Record ID'), *rows]
    s1, b1 = call(token, content='metadata', format='json', data=meta)
    s2, b2 = call(token, content='repeatingFormsEvents', format='json', data=json.load(open(os.path.join(d, f.replace('.json', '.repeating.json')))))
    names = {r['field_name'] for r in json.loads(call(token, content='metadata', format='json')[1])}
    missing = [r['field_name'] for r in rows if r['field_name'] not in names]
    print(f'{f[:-5]:32s} metadata {s1} ({b1[:60]})  repeating {s2} ({b2[:20]})  renamed/missing fields: {len(missing)} {missing[:3]}')
