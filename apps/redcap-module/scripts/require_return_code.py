"""Switch a project's interview survey to Save & Return Later WITH a return code.

    python3 -I scripts/require_return_code.py <state-dir> [--dry-run]

While the survey let respondents return without a code, the module marked
each started interview as a partial survey response (markResponseStarted).
Those participants were never shown a return code, so once a code is
required REDCap would ask them for one that they do not have. This script:

1. lists the responses that the module marked and that are still partial
   (module API action `unmark-partial`, dry run);
2. clears those marks (the same action; each change is written to the
   project's Logging page, and the record's data and interview progress do
   not change);
3. turns "Allow respondents to return without needing a return code" off for
   the interview survey (Save & Return Later stays on), by SQL as
   setup_demo.py sets survey options;
4. runs the action once more, in case an interview was marked between 2 and 3.

Then check that each record's survey link still opens its interview
(e2e/returncode-links.mjs).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from setup_demo import call, sql  # noqa: E402

state = sys.argv[1]
dry = '--dry-run' in sys.argv
project = json.load(open(os.path.join(state, 'project.json')))
token, survey = project['token'], project['surveys']['interview']


def unmark(dry_run):
    status, body = call(token, content='externalModule', prefix='network_canvas', action='unmark-partial',
                        format='json', returnFormat='json', dry_run='1' if dry_run else '')
    if status != 200:
        sys.exit(f'unmark-partial failed: {status} {body}')
    return json.loads(body)


print('before:', sql(f'select save_and_return, save_and_return_code_bypass from redcap_surveys where survey_id = {survey}'))
print('marked by the module and still partial:', unmark(True))
if dry:
    sys.exit(0)
print('cleared:', unmark(False))
sql(f'update redcap_surveys set save_and_return = 1, save_and_return_code_bypass = 0 where survey_id = {survey}')
print('after switching, again:', unmark(False))
print('after:', sql(f'select save_and_return, save_and_return_code_bypass from redcap_surveys where survey_id = {survey}'))
project['return_code'] = True
json.dump(project, open(os.path.join(state, 'project.json'), 'w'), indent=1)
