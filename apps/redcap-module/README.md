# Network Canvas REDCap module (prototype)

A REDCap External Module that runs the Network Canvas interview inside a REDCap
survey or data entry form, and saves the interview into the REDCap record.
REDCap manages the study (records, surveys, users and rights); Network Canvas
supplies the interview. The module also adds two pages to the project menu:

- **Network Canvas Architect**: Architect, inside REDCap, for writing the
  project's protocol. When the protocol is saved, Architect changes REDCap's
  fields to match it (directly in development, through Draft Mode in
  production) and publishes the version that interviews use.
- **Network Canvas export**: the same CSV and GraphML files that Interviewer
  produces, made from the REDCap records that the user may export.

## Status

This is a prototype for evaluation. **Do not use it with real participants or
on a production REDCap server.** It has been tested only on a local copy of
REDCap 17.3.28. It works only online, and the wording that it adds to the
interview is in English. Its storage design, settings and data may change
without a way to migrate existing projects.

## How it works

```
REDCap page (survey page or data entry form)
 ├─ NetworkCanvasModule.php  adds the interview to the instrument that hosts it
 ├─ host.js                  the bridge between the page and the module's PHP actions
 └─ <iframe> app/index.html  the interview (host/): loads the protocol and the saved
                             interview, runs @codaco/interview's Shell, and saves the
                             interview into the record at the end of each stage
Project menu
 ├─ Network Canvas Architect (pages/architect.php + architect/)
 └─ Network Canvas export    (pages/export.php + app/export.js)
```

The interview runs in a frame so that its styles and REDCap's styles do not
affect each other. Every request carries REDCap's signed context, so the
record is chosen by REDCap and never by the browser. The module's PHP checks
the user's rights and the record, and writes only to the module's own `nc_*`
instruments.

### Saving an unfinished interview

An unfinished interview is saved into the record, in the same way as the pages
of a multi-page survey. Each save writes the whole interview with the same code
that writes the finished interview: the ego fields, an instance of an
`nc_node_*` or `nc_edge_*` instrument for each node and edge, and the session
in the network file (`nc_network`), from which the interview resumes.
`nc_status` is 1 ("In progress") until the interview finishes. Because the
answers are in the record, REDCap's own features apply to them: deleting the
record, user rights, data access groups, exports and locking.

The interview is saved:

- at the end of each stage in which the participant changed something;
- when the page is closed or hidden, when the participant leaves the
  interview, and when the interview finishes, even if only the stage has
  changed;
- after one minute without changes, if anything has not been saved yet (for
  example, answers on a stage that the participant has stopped working on).

Between saves, the browser keeps an encrypted copy of every change. If the
participant returns in the same browser, changes that did not reach REDCap
are saved then.

The network file also contains a revision number. A window or device that was
opened before another one saved the interview cannot save over the newer
answers: its next save is refused, and it asks the participant to reload the
page.

Each save stores a new network file. While the interview is in progress, the
file that a save replaces is marked for deletion: REDCap's file version
history shows it as deleted, and REDCap deletes it from the server 30 days
later. The file of a finished interview is kept. Each save also adds entries
to the record's audit log (REDCap's Logging page): one for the record's own
fields, one for each instance that changed (two for a new instance), and one
when REDCap recalculates calculated fields.

Earlier versions of the module saved an unfinished interview in the module's
log rather than in the record. The first request or project page of each
project after the upgrade moves every such interview into its record (the
network file, from which the interview resumes; the other fields are written
at the next save). It then removes all of these log entries, including those
of records that have been deleted. A project setting records that this has
been done, so it runs only once.

## Structure

| Path            | Contents                                                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `module/`       | The External Module's PHP, `config.json`, `host.js` and pages. The build adds the JavaScript bundles to a copy of this folder.                                                                                 |
| `host/`         | The interview bundle (`vite.config.ts`) and the export page script (`vite.export.config.ts`). `host/src/redcap/` maps a protocol's codebook to REDCap instruments and fields, and back.                        |
| `architect/`    | Architect built from `apps/architect`'s source, with two toolbar components replaced by REDCap versions (`architect/src/redcap/`) and an entry (`bridge.ts`) that loads and saves the protocol through REDCap. |
| `scripts/`      | The build, a copy to a local REDCap, and Python scripts that set up test projects in a local REDCap.                                                                                                           |
| `e2e/`          | Headless Playwright scripts that drive a local REDCap. They are run by hand and are not part of the test suite.                                                                                                |
| `local-redcap/` | A Docker Compose stack for a local REDCap. It does not include REDCap.                                                                                                                                         |

The build applies two changes at build time, so no file elsewhere in the
monorepo changes:

- `nc-roster-ids` (`host/rosterIds.ts`) keeps the `_uid` of a row of the
  previous-wave roster, so that a person brought forward from an earlier wave
  keeps the same ID. Only rows that the module marks with their node type
  keep their `_uid`, and only when the roster is read for that node type.
  Every other roster row gets the ID that the interview normally gives it. The
  build fails if the patched line has changed. `host/scripts/roster-ids.test.ts`
  tests the patch (`node --test host/scripts/roster-ids.test.ts`).
- `noEvalWords` (`architect/vite.config.ts`) writes the "e" of words such as
  "evalúan" in Architect's translations as a JavaScript escape. REDCap's
  External Module security scan reports any word that starts with "eval" as a
  call to `eval()`.

## Prerequisites

- The monorepo's toolchain (Node.js and pnpm, as in the repository root).
- Docker, for the local REDCap.
- Python 3, for the setup scripts.
- A REDCap package (the `redcap<version>.zip` file). **REDCap is licensed
  software and is not included.** Each developer must get it through their own
  institution, which must be a REDCap consortium partner and must agree to
  Vanderbilt University's licence. Never commit REDCap's source, or any part
  of it, to this repository.

## Setting up a local REDCap

1. Copy `local-redcap/` to a folder outside the repository, for example
   `~/Projects/redcap-local`. The scripts look for it there, or in the folder
   named by the `REDCAP_LOCAL_DIR` environment variable.
2. In that folder, copy `.env.example` to `.env` and replace each `change-me`
   value with a long random string.
3. Unzip the REDCap package into `src/`, so that `src/redcap/` contains
   `install.php` and a `redcap_v<version>` folder. Set `REDCAP_VERSION` in
   `.env` to that version.
4. In `src/redcap/database.php`, set the connection details and the salt from
   the environment that `compose.yaml` provides:

   ```php
   $hostname = getenv('REDCAP_DB_HOST');
   $db       = getenv('REDCAP_DB_NAME');
   $username = getenv('REDCAP_DB_USER');
   $password = getenv('REDCAP_DB_PASSWORD');
   $salt     = getenv('REDCAP_SALT');
   ```

5. Run `docker compose up -d --build`, open
   http://localhost:8090/redcap/install.php and follow REDCap's installer
   (create the `admin` user with the password in `.env`, and turn the API on).
   In the Control Center, set the upload folder to `/var/redcap/edocs/`.
   Create a super API token for `admin`, and put it in `.env`
   (`REDCAP_SUPER_API_TOKEN`).

REDCap is at http://localhost:8090/redcap/, and Mailpit, which receives every
email that REDCap sends, is at http://localhost:8091/. Both listen on
127.0.0.1 only.

The module also uses External Module hooks that have been proposed to REDCap
but are not part of it. All are optional.

- `redcap_module_draft_mode_changed($project_id, $action)`, with `$action` one
  of `enter`, `submit`, `approve`, `auto_approve`, `reject`, `reset` and
  `cancel`, and `redcap_module_project_status_changed($project_id,
  $old_status, $new_status)`. With them, the request that changes the project
  (whoever makes it, with Architect closed) writes waiting changes into a
  draft that has just been opened, makes new instruments repeating and gives
  users rights to them after an approval, and records the change for
  Architect's status. Without them, the module finds out only when Architect
  is open and next checks the project's status, or (for repeating
  instruments and rights) when someone next opens a project page.
- `redcap_module_survey_requires_return_code` lets a participant's own link
  (invitation, Automated Survey Invitation, Survey Queue) reopen an interview
  in progress when the interview survey requires a return code, and when Save
  & Return Later is off, where REDCap would otherwise offer only "Start over"
  (which erases the answers); the public link still asks for the code. Where
  REDCap has it, the module also marks a started interview as a partial
  survey response on such a survey. Without it, the module marks responses
  only on a survey that allows returning without a code.
- `redcap_module_survey_settings_saved` (used only without
  `redcap_module_survey_requires_return_code`). When a researcher changes the
  interview survey so that it no longer lets respondents return without a
  code, the module clears its partial-response marks at once. Without the
  hook, the module clears a participant's mark when they next open their
  link; run the module's `unmark-partial` API action
  (`scripts/require_return_code.py`) to clear them all after the change.

## Building and installing the module

```bash
pnpm --filter @codaco/redcap-module build
```

The build makes `dist/network_canvas_v<version>/` (the module folder, with
the interview, the export page and Architect) and
`dist/network_canvas_v<version>.zip`. To install the module on a REDCap
server, unzip the zip into REDCap's `modules/` folder, then enable the module
in the Control Center (External Modules) and in the project. In the
project's module settings, choose the instrument that hosts the interview.
Do not choose the project's first instrument, unless your REDCap supports
the `@CREATE-RECORD-ON-OPEN` action tag (a proposed REDCap change). A public
survey link opens the first instrument before REDCap has saved the record,
and the interview cannot start without one. The module puts the tag on its
`nc_status` field; where REDCap supports it, REDCap saves the record as soon
as the participant opens the survey and continues on the record's own survey
link, so the interview can be the first page. Architect then stops warning
about the first instrument.

For a local REDCap, `pnpm --filter @codaco/redcap-module deploy:local` copies
the built folder into `src/redcap/modules/`, where REDCap uses it at once.

`pnpm --filter @codaco/redcap-module dev` starts the interview outside REDCap
at http://localhost:4310/?protocol=./SNAAPS_v1.0.netcanvas, with any protocol
in `apps/networkcanvas.com/public/protocols/protocol-gallery/`.

## Running the unit tests

```bash
pnpm --filter @codaco/redcap-module test:unit
```

These tests (`host/scripts/*.test.ts`) run in Node and need no REDCap. They
are run by hand and are not part of the repository's test suite.

## Running the e2e scripts

The scripts in `e2e/` and `scripts/` work only with a local REDCap that was set
up as described above. They read its `.env` (never printing the values) and
run its database commands through `docker compose`. Each script's first
comment says what it checks and how to run it. A typical run:

```bash
cd apps/redcap-module
STATE=~/Projects/redcap-local/state/demo     # receives the project's API token
P=../networkcanvas.com/public/protocols/protocol-gallery/SNAAPS_v1.0.netcanvas
python3 -I scripts/setup_demo.py $P $STATE --asi
node e2e/survey.mjs $STATE <screenshot-folder>       # self-administered
node e2e/coproduced.mjs $STATE <screenshot-folder>   # co-produced
python3 -I scripts/verify_record.py $STATE 1

python3 -I scripts/setup_architect.py $STATE-architect --title "Architect demo"
node e2e/arch-dev.mjs $STATE-architect <screenshot-folder>
```

The setup scripts create projects and enable the module with SQL, which the
REDCap API cannot do. Use them only on a local REDCap. Keep the state folders
outside the repository, because they contain API tokens.

## Known limitations

- Online only. A save larger than about 60 KB cannot be sent while the page
  closes; the encrypted copy in the browser covers it only if the participant
  returns in the same browser. A save sends the session and the record's
  fields, so this limit is reached sooner than the size of the session
  suggests.
- A save that REDCap refuses (for example, because the record is locked) is
  not reported to the participant until the interview finishes.
- A protocol file in an earlier schema than the interview's is migrated each
  time that the interview loads, and the migration gives the protocol's
  objects new IDs each time. Such an interview cannot resume, and starts
  again. Protocols published by Architect in REDCap are in the current schema
  and are not affected.
- The wording that the module adds to the interview (for example, "Save and
  return later") is in English only.
- Architect does not support longitudinal projects (events) yet. The
  interview does: each event that the interview instrument is designated for
  has its own interview.
- The module checks which fields and which record are written, but it trusts
  the values that the interview sends (REDCap still validates them by field
  type).

## Contributing

Work on this module happens on the `integration/redcap-module` branch. Create
a branch from it, and open a pull request into `integration/redcap-module`
(not into `main`). CI runs on those pull requests. The usual repository rules
in `CLAUDE.md` apply. The module is a private package and is not released, so
it needs no changeset.
