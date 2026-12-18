"""Make a changed copy of a .netcanvas protocol, for the protocol-change tests.

    python3 -I scripts/protocol_variant.py <in.netcanvas> <out.netcanvas>
        [--add-variable Person:new_var:text] [--remove-option Person:FREQ_INTERACT:1]
        [--add-choice-variable "Person:closeness:ordinal:Very close|Not close"]
        [--reorder-options Person:closeness] [--add-option "Person:closeness:Acquaintance"]
        [--remove-variable Person:closeness]

Node types are named as in the codebook; variables by their `name`.

An option that the script creates has the shape of the protocol's schema: a
label and a value up to schema 8; from schema 9, also an `id` (a UUID) and a
label in the protocol's default language (`localization.defaultLocale`).
"""
import argparse
import json
import uuid
import zipfile

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('dst')
ap.add_argument('--add-variable', action='append', default=[])
ap.add_argument('--remove-option', action='append', default=[])
ap.add_argument('--add-choice-variable', action='append', default=[], help='Type:name:ordinal|categorical:value|value|…')
ap.add_argument('--reorder-options', action='append', default=[], help='Type:name (reverses the options)')
ap.add_argument('--add-option', action='append', default=[], help='Type:name:value (added first)')
ap.add_argument('--remove-variable', action='append', default=[], help='Type:name (its id is gone for good)')
a = ap.parse_args()

zin = zipfile.ZipFile(a.src)
protocol = json.loads(zin.read('protocol.json'))


def new_option(value):
    """An option with this value, labelled with the value, in the protocol's schema."""
    if protocol.get('schemaVersion', 0) < 9:
        return {'label': value, 'value': value}
    locale = protocol['localization']['defaultLocale']
    return {'id': str(uuid.uuid4()), 'label': {locale: value}, 'value': value}


def node_type(name):
    for t in protocol['codebook']['node'].values():
        if t.get('name') == name:
            return t
    raise SystemExit(f'no node type {name}')


for spec in a.add_variable:
    tname, vname, vtype = spec.split(':')
    node_type(tname)['variables'][str(uuid.uuid4())] = {'name': vname, 'type': vtype}
def variable(tname, vname):
    return next(v for v in node_type(tname)['variables'].values() if v['name'] == vname)


for spec in a.add_choice_variable:
    tname, vname, vtype, values = spec.split(':', 3)
    node_type(tname)['variables'][str(uuid.uuid4())] = {
        'name': vname, 'type': vtype,
        'component': 'RadioGroup' if vtype == 'ordinal' else 'CheckboxGroup',
        'options': [new_option(v) for v in values.split('|')],
    }
for spec in a.reorder_options:
    tname, vname = spec.split(':')
    variable(tname, vname)['options'].reverse()
for spec in a.add_option:
    tname, vname, value = spec.split(':', 2)
    variable(tname, vname)['options'].insert(0, new_option(value))
for spec in a.remove_variable:
    tname, vname = spec.split(':')
    t = node_type(tname)
    t['variables'] = {k: v for k, v in t['variables'].items() if v['name'] != vname}
for spec in a.remove_option:
    tname, vname, value = spec.split(':')
    var = next(v for v in node_type(tname)['variables'].values() if v['name'] == vname)
    before = len(var['options'])
    var['options'] = [o for o in var['options'] if str(o['value']) != value]
    assert len(var['options']) == before - 1, f'option {value} not found'

with zipfile.ZipFile(a.dst, 'w', zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = json.dumps(protocol).encode() if item.filename == 'protocol.json' else zin.read(item.filename)
        zout.writestr(item, data)
print('written', a.dst)
