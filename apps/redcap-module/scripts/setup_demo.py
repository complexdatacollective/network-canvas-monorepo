"""Create and configure a demo project for the Network Canvas EM prototype.

    python3 -I scripts/setup_demo.py <protocol.netcanvas> <state-dir> [--title T]
        [--no-dictionary] [--no-save-return | --return-without-code] [--asi] [--no-autostart]
        [--host-first]

Save & Return Later with a return code is on by default for the interview survey.

Creates "NC prototype – <protocol>" with the super API token. The study's own
instruments (consent, interview, followup) are imported first; the module's
parts are then merged into that dictionary through the same code that
Architect uses (gen-dictionary.mjs --current -> dictionaryMerge.ts) and
imported through the API. With --no-dictionary the module's parts are left
out, for Architect to add when it saves the protocol. It
enables surveys and a survey queue (SQL: REDCap's API cannot), enables the
module for the project and uploads the protocol through the module's API
action. The new project's API token and ids are written to <state-dir>
(keep it outside the repository).

Test-only local instance: credentials come from the local REDCap's .env
($REDCAP_LOCAL_DIR, by default ~/Projects/redcap-local).
"""
import argparse
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
REDCAP = os.environ.get('REDCAP_LOCAL_DIR', os.path.expanduser('~/Projects/redcap-local'))
API = 'http://localhost:8090/redcap/api/'
HOST = 'interview'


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
    req = urllib.request.Request(API, data=urllib.parse.urlencode(params).encode())
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def upload(token, path, **params):
    boundary = uuid.uuid4().hex
    parts = []
    for k, v in {**params, 'token': token}.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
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


def q(s):
    return "'" + str(s).replace('\\', '\\\\').replace("'", "''") + "'"


def F(name, form, ftype, label, **kw):
    row = dict(field_name=name, form_name=form, section_header='', field_type=ftype, field_label=label,
               select_choices_or_calculations='', field_note='', text_validation_type_or_show_slider_number='',
               text_validation_min='', text_validation_max='', identifier='', branching_logic='', required_field='',
               custom_alignment='', question_number='', matrix_group_name='', matrix_ranking='', field_annotation='')
    row.update(kw)
    return row


def generate(protocol, state, name, current=None):
    """The module's own generation path (gen-dictionary.mjs -> dictionaryMerge.ts)."""
    out = os.path.join(state, f'{name}.dictionary.json')
    rep = os.path.join(state, f'{name}.repeating.json')
    labels = os.path.join(state, f'{name}.labels.json')
    cmd = ['node', os.path.join(ROOT, 'host/scripts/gen-dictionary.mjs'), protocol, '--host', HOST,
           '--json', out, '--repeating', rep, '--labels', labels, '--csv', os.path.join(state, f'{name}.dictionary.csv')]
    if current:
        cmd += ['--current', current]
    subprocess.run(cmd, check=True)
    return json.load(open(out)), json.load(open(rep)), json.load(open(labels))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('protocol')
    ap.add_argument('state')
    ap.add_argument('--title', help='project title (default: NC prototype – <protocol>)')
    ap.add_argument('--no-dictionary', action='store_true',
                    help="leave out the module's fields, for Architect to add")
    # Save & Return Later with a return code is the default: REDCap advises
    # against returning without a code when a survey collects identifying
    # information, which an interview does.
    ap.add_argument('--save-return', action='store_true', default=True,
                    help='Save & Return Later on the interview survey, with a return code (default)')
    ap.add_argument('--no-save-return', dest='save_return', action='store_false',
                    help='no Save & Return Later on the interview survey')
    ap.add_argument('--return-without-code', action='store_true',
                    help="also 'Allow respondents to return without needing a return code' (REDCap advises against it for identifying data)")
    ap.add_argument('--asi', action='store_true',
                    help='Automated Survey Invitation: invite to the interview when the consent survey is completed')
    ap.add_argument('--no-autostart', action='store_true', help='the survey queue does not auto-start the interview')
    ap.add_argument('--host-first', action='store_true',
                    help='the interview is the first instrument (its public survey link opens the interview)')
    a = ap.parse_args()
    protocol, state = a.protocol, a.state
    os.makedirs(state, exist_ok=True)
    name = os.path.basename(protocol).rsplit('.', 1)[0]

    # 1. Project
    status, token = call(ENV['REDCAP_SUPER_API_TOKEN'], content='project', format='json',
                         data=[{'project_title': a.title or f'NC prototype – {name}', 'purpose': 0, 'surveys_enabled': 1}])
    assert status == 200 and len(token) == 32, token
    pid = int(json.loads(call(token, content='project', format='json')[1])['project_id'])
    print('project', pid)

    # 2. The researcher's own instruments first, then the module's parts merged
    #    into the dictionary exactly as Architect does it.
    study = [
        F('record_id', HOST if a.host_first else 'consent', 'text', 'Record ID'),
        F('consent_name', 'consent', 'text', 'Your first name', identifier='y'),
        F('consent_email', 'consent', 'text', 'Your email address', identifier='y',
          text_validation_type_or_show_slider_number='email'),
        F('consent_agree', 'consent', 'yesno', 'I agree to take part in this study', required_field='y'),
        F('interview_intro', HOST, 'descriptive', 'The Network Canvas interview runs on this page.'),
        F('followup_q', 'followup', 'radio', 'How easy was the interview?', select_choices_or_calculations='1, Easy | 2, OK | 3, Hard'),
        F('followup_comment', 'followup', 'notes', 'Anything else you want to tell us?'),
    ]
    if a.host_first:
        study = [study[0], study[4]] + study[1:4] + study[5:]
    status, body = call(token, content='metadata', format='json', data=study)
    print('study instruments', status, body[:200])
    labels = {}
    if not a.no_dictionary:
        current = os.path.join(state, f'{name}.current.json')
        open(current, 'w').write(call(token, content='metadata', format='json')[1])
        merged, repeating, labels = generate(protocol, state, name, current)
        status, body = call(token, content='metadata', format='json', data=merged)
        print('merged dictionary import', status, body[:200])
        status, body = call(token, content='repeatingFormsEvents', format='json', data=repeating)
        print('repeating forms', status, body[:200])

    # Readable instrument names for the generated instruments, the same as
    # Architect gives them ("Network Canvas node: Person").
    for form, label in labels.items():
        sql(f"update redcap_metadata set form_menu_description = {q(label)} where project_id = {pid} and form_name = {q(form)} and form_menu_description is not null")
    sql(f"update redcap_metadata set form_menu_description = 'Interview' where project_id = {pid} and form_name = 'interview' and form_menu_description is not null")

    # 3. Surveys + queue (no API for either).
    event_id = int(sql(f'select e.event_id from redcap_events_metadata e join redcap_events_arms a on a.arm_id = e.arm_id where a.project_id = {pid} limit 1'))
    survey_ids = {}
    for form, title, sar in [('consent', 'Study consent', 0), (HOST, 'Your social network', 1 if a.save_return else 0), ('followup', 'A few last questions', 0)]:
        sql(f"insert into redcap_surveys (project_id, form_name, title, instructions, acknowledgement, survey_enabled, save_and_return, question_auto_numbering, view_results) "
            f"values ({pid}, {q(form)}, {q(title)}, '', {q('Thank you!')}, 1, {sar}, 0, 0)")
        survey_ids[form] = int(sql(f'select survey_id from redcap_surveys where project_id = {pid} and form_name = {q(form)}'))
    if a.save_return and a.return_without_code:
        sql(f"update redcap_surveys set save_and_return_code_bypass = 1 where survey_id = {survey_ids[HOST]}")
    autostart = 0 if a.no_autostart else 1
    first = HOST if a.host_first else 'consent'
    if a.host_first:
        sql(f"insert into redcap_surveys_queue (survey_id, event_id, active, auto_start, condition_surveycomplete_survey_id, condition_surveycomplete_event_id, condition_andor) values "
            f"({survey_ids[HOST]}, {event_id}, 1, 0, null, null, 'AND'), "
            f"({survey_ids['followup']}, {event_id}, 1, 1, {survey_ids[HOST]}, {event_id}, 'AND')")
    else:
        sql(f"insert into redcap_surveys_queue (survey_id, event_id, active, auto_start, condition_surveycomplete_survey_id, condition_surveycomplete_event_id, condition_andor) values "
            f"({survey_ids['consent']}, {event_id}, 1, 0, null, null, 'AND'), "
            f"({survey_ids[HOST]}, {event_id}, 1, {autostart}, {survey_ids['consent']}, {event_id}, 'AND'), "
            f"({survey_ids['followup']}, {event_id}, 1, 1, {survey_ids[HOST]}, {event_id}, 'AND')")
    # The participant's email address for invitations comes from the consent survey.
    sql(f"update redcap_projects set surveys_enabled = 1, survey_email_participant_field = 'consent_email' where project_id = {pid}")
    if a.asi:
        body = ('<p>Thank you for agreeing to take part.</p>'
                '<p>Open your interview: [survey-link]</p>'
                '<p>All of your surveys: [survey-queue-link]</p>')
        sql("insert into redcap_surveys_scheduler (survey_id, event_id, active, email_subject, email_content, email_sender, "
            "condition_surveycomplete_survey_id, condition_surveycomplete_event_id, condition_andor, condition_send_time_option, delivery_type) values "
            f"({survey_ids[HOST]}, {event_id}, 1, 'Your Network Canvas interview', {q(body)}, 'study@redcap.test', "
            f"{survey_ids['consent']}, {event_id}, 'AND', 'IMMEDIATELY', 'EMAIL')")
    # The public survey link for the first instrument.
    if not sql(f"select hash from redcap_surveys_participants where survey_id = {survey_ids[first]} and participant_email is null"):
        h = uuid.uuid4().hex[:10].upper()
        sql(f"insert into redcap_surveys_participants (survey_id, event_id, hash, legacy_hash) values ({survey_ids[first]}, {event_id}, {q(h)}, null)")
    public_hash = sql(f"select hash from redcap_surveys_participants where survey_id = {survey_ids[first]} and participant_email is null limit 1")

    # 4. Module: system-enabled once, then enabled for this project.
    mid = sql("select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'")
    if not mid:
        sql("insert into redcap_external_modules (directory_prefix) values ('network_canvas')")
        mid = sql("select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'")
        sql(f"insert into redcap_external_module_settings (external_module_id, project_id, `key`, type, value) values ({mid}, null, 'version', 'string', 'v0.1.0')")
    sql(f"insert into redcap_external_module_settings (external_module_id, project_id, `key`, type, value) values "
        f"({mid}, {pid}, 'enabled', 'boolean', 'true'), ({mid}, {pid}, 'interview-instrument', 'string', {q(HOST)})")
    status, body = upload(token, protocol, content='externalModule', prefix='network_canvas', action='upload-protocol', format='json', returnFormat='json')
    print('protocol upload', status, body)

    state_file = os.path.join(state, 'project.json')
    json.dump({'pid': pid, 'token': token, 'event_id': event_id, 'surveys': survey_ids,
               'public_survey': f'http://localhost:8090/redcap/surveys/?s={public_hash}', 'name': name,
               'save_return': a.save_return, 'asi': a.asi}, open(state_file, 'w'), indent=1)
    os.chmod(state_file, 0o600)
    print('state written to', state_file)


if __name__ == '__main__':
    main()
