"""Create a temporary longitudinal project for the Network Canvas EM prototype.

    python3 -I scripts/setup_longitudinal.py <protocol.netcanvas> <state-dir> [--title T]

Two events in one arm, "Wave 1" (day 0) and "Wave 2" (day 180). The consent
survey is designated in Wave 1 only; the interview instrument and the
module's nc_ instruments in both, with nc_node_* repeating in both events.
Surveys: consent (public link, Wave 1), interview (Save & Return Later with a
return code). Survey Queue: consent -> interview (Wave 1, auto-start);
interview in Wave 2 when the Wave 1 interview is complete. Automated Survey
Invitation: the Wave 2 interview, sent when the Wave 1 interview is
complete (immediately here; a study would wait for the wave's date).

Uses setup_demo.py's helpers (API through the super token, SQL for what the
API cannot do). Test-only local instance.
"""
import argparse
import json
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from setup_demo import ENV, F, HOST, call, generate, q, sql, upload  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('protocol')
    ap.add_argument('state')
    ap.add_argument('--title', default='NC tmp – longitudinal')
    a = ap.parse_args()
    os.makedirs(a.state, exist_ok=True)
    name = os.path.basename(a.protocol).rsplit('.', 1)[0]

    status, token = call(ENV['REDCAP_SUPER_API_TOKEN'], content='project', format='json',
                         data=[{'project_title': a.title, 'purpose': 0, 'surveys_enabled': 1, 'is_longitudinal': 1}])
    assert status == 200 and len(token) == 32, token
    pid = int(json.loads(call(token, content='project', format='json')[1])['project_id'])
    print('project', pid)

    study = [
        F('record_id', 'consent', 'text', 'Record ID'),
        F('consent_name', 'consent', 'text', 'Your first name', identifier='y'),
        F('consent_email', 'consent', 'text', 'Your email address', identifier='y',
          text_validation_type_or_show_slider_number='email'),
        F('consent_agree', 'consent', 'yesno', 'I agree to take part in this study', required_field='y'),
        F('interview_intro', HOST, 'descriptive', 'The Network Canvas interview runs on this page.'),
    ]
    print('study instruments', *call(token, content='metadata', format='json', data=study))
    current = os.path.join(a.state, f'{name}.current.json')
    open(current, 'w').write(call(token, content='metadata', format='json')[1])
    merged, repeating, labels = generate(a.protocol, a.state, name, current)
    print('merged dictionary', *call(token, content='metadata', format='json', data=merged))

    # Events (development: the API may replace them), designations, repeating.
    events = [
        {'event_name': 'Wave 1', 'arm_num': 1, 'day_offset': 0, 'offset_min': 0, 'offset_max': 0},
        {'event_name': 'Wave 2', 'arm_num': 1, 'day_offset': 180, 'offset_min': 0, 'offset_max': 30},
    ]
    print('events', *call(token, content='event', action='import', override=1, format='json', data=events))
    evs = json.loads(call(token, content='event', format='json')[1])
    names = [e['unique_event_name'] for e in evs]
    print('unique event names', names)
    w1, w2 = names
    forms = [HOST] + [r['form_name'] for r in repeating] + ['nc_ego']
    mapping = [{'arm_num': 1, 'unique_event_name': w1, 'form': 'consent'}]
    for ev in (w1, w2):
        mapping += [{'arm_num': 1, 'unique_event_name': ev, 'form': f} for f in dict.fromkeys(forms)]
    print('designations', *call(token, content='formEventMapping', format='json', data=mapping))
    rep = [{'event_name': ev, 'form_name': r['form_name'], 'custom_form_label': r['custom_form_label']}
           for ev in (w1, w2) for r in repeating]
    print('repeating forms', *call(token, content='repeatingFormsEvents', format='json', data=rep))

    for form, label in labels.items():
        sql(f"update redcap_metadata set form_menu_description = {q(label)} where project_id = {pid} and form_name = {q(form)} and form_menu_description is not null")
    sql(f"update redcap_metadata set form_menu_description = 'Interview' where project_id = {pid} and form_name = 'interview' and form_menu_description is not null")

    ev_id = {e['unique_event_name']: int(sql(
        f"select e.event_id from redcap_events_metadata e join redcap_events_arms a on a.arm_id = e.arm_id "
        f"where a.project_id = {pid} and e.descrip = {q(e['event_name'])}")) for e in evs}
    e1, e2 = ev_id[w1], ev_id[w2]

    survey_ids = {}
    for form, title, sar in [('consent', 'Study consent', 0), (HOST, 'Your social network', 1)]:
        sql(f"insert into redcap_surveys (project_id, form_name, title, instructions, acknowledgement, survey_enabled, save_and_return, question_auto_numbering, view_results) "
            f"values ({pid}, {q(form)}, {q(title)}, '', {q('Thank you!')}, 1, {sar}, 0, 0)")
        survey_ids[form] = int(sql(f'select survey_id from redcap_surveys where project_id = {pid} and form_name = {q(form)}'))
    s_c, s_i = survey_ids['consent'], survey_ids[HOST]
    sql("insert into redcap_surveys_queue (survey_id, event_id, active, auto_start, condition_surveycomplete_survey_id, condition_surveycomplete_event_id, condition_andor) values "
        f"({s_c}, {e1}, 1, 0, null, null, 'AND'), "
        f"({s_i}, {e1}, 1, 1, {s_c}, {e1}, 'AND'), "
        f"({s_i}, {e2}, 1, 0, {s_i}, {e1}, 'AND')")
    sql(f"update redcap_projects set surveys_enabled = 1, survey_email_participant_field = 'consent_email' where project_id = {pid}")
    body = ('<p>Thank you for taking part again.</p>'
            '<p>Open your second interview: [survey-link]</p>'
            '<p>All of your surveys: [survey-queue-link]</p>')
    sql("insert into redcap_surveys_scheduler (survey_id, event_id, active, email_subject, email_content, email_sender, "
        "condition_surveycomplete_survey_id, condition_surveycomplete_event_id, condition_andor, condition_send_time_option, delivery_type) values "
        f"({s_i}, {e2}, 1, 'Your second Network Canvas interview', {q(body)}, 'study@redcap.test', "
        f"{s_i}, {e1}, 'AND', 'IMMEDIATELY', 'EMAIL')")
    h = uuid.uuid4().hex[:10].upper()
    sql(f"insert into redcap_surveys_participants (survey_id, event_id, hash, legacy_hash) values ({s_c}, {e1}, {q(h)}, null)")

    mid = sql("select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'")
    sql(f"insert into redcap_external_module_settings (external_module_id, project_id, `key`, type, value) values "
        f"({mid}, {pid}, 'enabled', 'boolean', 'true'), ({mid}, {pid}, 'interview-instrument', 'string', {q(HOST)})")
    print('protocol upload', *upload(token, a.protocol, content='externalModule', prefix='network_canvas', action='upload-protocol', format='json', returnFormat='json'))

    state_file = os.path.join(a.state, 'project.json')
    json.dump({'pid': pid, 'token': token, 'event_id': e1, 'events': {w1: e1, w2: e2}, 'surveys': survey_ids,
               'public_survey': f'http://localhost:8090/redcap/surveys/?s={h}', 'name': name,
               'save_return': True, 'asi': True}, open(state_file, 'w'), indent=1)
    os.chmod(state_file, 0o600)
    print('state written to', state_file)


if __name__ == '__main__':
    main()
