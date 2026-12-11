<?php
namespace NetworkCanvas\NetworkCanvasModule;

use ExternalModules\AbstractExternalModule;

require_once __DIR__ . '/ArchitectTrait.php';
require_once __DIR__ . '/ExportTrait.php';
require_once __DIR__ . '/ResourceTrait.php';
require_once __DIR__ . '/SecretTrait.php';

/**
 * Prototype: runs the Network Canvas interview (a static bundle in app/) inside
 * a REDCap survey page (self-administered) or data entry form (co-produced),
 * and saves the interview into the record.
 *
 * The browser decides HOW the network maps onto REDCap (the bundle's storage
 * design); this class only enforces the contract every design keeps:
 * it writes only `nc_*` instruments plus its own `nc_*` fields on the host
 * instrument, only for the record REDCap's trusted context names, and only
 * fields that exist in the project's metadata.
 *
 * An unfinished interview is saved into the record like the pages of a
 * multi-page survey: at the end of each stage (and when the page closes, or
 * after a minute without changes), the interview's fields and the session in
 * the network file (nc_network) are written with the same code as the finish,
 * and nc_status stays 1 ("In progress") until the interview finishes. The
 * network file also contains a revision number, so that a second window or
 * device that has not seen the latest save is refused.
 */
class NetworkCanvasModule extends AbstractExternalModule
{
    use ArchitectTrait; // pages/architect.php: Architect inside REDCap
    use ExportTrait; // pages/export.php: Network Canvas's own export files
    use ResourceTrait; // pages/resource*.php: protocol resources as REDCap files
    use SecretTrait; // API keys in protocols, encrypted at rest

    const HOST_FIELDS = [
        'status' => 'nc_status',
        'sessionId' => 'nc_session_id',
        'mode' => 'nc_mode',
        'interviewer' => 'nc_interviewer',
        'started' => 'nc_started',
        'finished' => 'nc_finished',
        'outcome' => 'nc_outcome',
        'protocol' => 'nc_protocol',
        'network' => 'nc_network',
        'moduleVersion' => 'nc_module_version',
        'runtimeVersion' => 'nc_runtime_version',
    ];
    const TEMP_RECORD_PREFIX = 'external-modules-temporary-record-id';
    /**
     * Earlier versions of the module kept the unfinished session in a module
     * log entry with this message. migrateLegacyProgress() moves each such
     * interview into its record once per project, and removes the entries.
     */
    const LEGACY_PROGRESS_LOG = 'nc-progress';
    /** Project setting: when migrateLegacyProgress() finished for the project. */
    const LEGACY_MOVED_SETTING = 'legacy-progress-moved';

    /* ------------------------------------------------------------- hooks */

    public function redcap_survey_page($project_id, $record, $instrument, $event_id, $group_id, $survey_hash, $response_id, $repeat_instance)
    {
        if ($instrument !== $this->getProjectSetting('interview-instrument')) return;
        if ($record === null || $record === '') {
            // A public survey link creates the record on submit, so the interview
            // has no record to save into yet (unless REDCap supports
            // @CREATE-RECORD-ON-OPEN, which creates it when the survey opens).
            echo '<div class="alert alert-danger" style="margin:20px">This interview has to be reached from an earlier survey in this project.</div>';
            return;
        }
        // Longitudinal: each event (wave) has its own interview.
        if (($this->getHostValues($project_id, $record, $this->interviewEvent($project_id, $event_id))['nc_status'] ?? '') === '2') return; // finished: let REDCap show its page
        $this->inject($project_id, (string)$record, 'survey', $instrument, $event_id);
    }

    public function redcap_data_entry_form($project_id, $record, $instrument, $event_id, $group_id, $repeat_instance)
    {
        if ($instrument !== $this->getProjectSetting('interview-instrument')) return;
        if ($record === null || str_starts_with((string)$record, self::TEMP_RECORD_PREFIX) || !\Records::recordExists($project_id, $record)) {
            echo '<div class="alert alert-warning">Save this record before starting the Network Canvas interview.</div>';
            return;
        }
        $this->inject($project_id, (string)$record, 'data-entry', $instrument, $event_id);
    }

    /**
     * A form of the network (an `nc_` instrument) saved on the data entry
     * page, including "Delete data for THIS FORM only": the summary fields
     * (counts and densities) are calculated again from the record's data, so
     * they describe the network as it is now. (REDCap::saveData, which the
     * module itself uses, calls no hooks.)
     */
    public function redcap_save_record($project_id, $record, $instrument, $event_id, $group_id, $survey_hash, $response_id, $repeat_instance)
    {
        if (!is_string($instrument) || !str_starts_with($instrument, 'nc_')) return;
        $this->updateSummary((int)$project_id, (string)$record, $this->interviewEvent($project_id, $event_id));
    }

    /**
     * Proposed hook (not in REDCap yet; see redcap_module_draft_mode_changed
     * in the External Module framework's hooks.md): the project's Draft Mode
     * changed. $action is enter, submit, approve, auto_approve, reject,
     * reset or cancel. Architect's part is in ArchitectTrait.php.
     */
    public function redcap_module_draft_mode_changed($project_id, $action)
    {
        if (!$project_id) return;
        $this->archDraftModeChanged((int)$project_id, (string)$action);
    }

    /**
     * Proposed hook (not in REDCap yet): the project moved between
     * development (0), production (1) and analysis/cleanup (2). Moving back
     * to development also discards an open or submitted draft.
     */
    public function redcap_module_project_status_changed($project_id, $old_status, $new_status)
    {
        if (!$project_id) return;
        $this->archDraftModeChanged((int)$project_id, 'status_' . (int)$old_status . '_to_' . (int)$new_status);
    }

    /**
     * Proposed hook (not in REDCap yet; see
     * redcap_module_survey_requires_return_code in the External Module
     * framework's hooks.md): a participant opened their own link (an
     * invitation, an Automated Survey Invitation, the Survey Queue or the
     * record's survey link) to a started response, which REDCap would not
     * reopen from the link alone: it asks for the return code (Save &
     * Return Later on) or offers only "Start over" (Save & Return Later
     * off). REDCap never asks this for the public survey link.
     *
     * The module lets the participant's own link reopen their interview
     * while it is in progress, as "return without a code" would, and only
     * then: the interview instrument, in an event that has the interview,
     * a link that REDCap made for this record (a participant row with an
     * email address, never the public link's row), and a response that is
     * not completed. Every other case is left to REDCap (null), so the
     * public link, a finished interview and the project's other surveys
     * still ask for the code.
     */
    public function redcap_module_survey_requires_return_code($project_id, $record, $instrument, $event_id, $repeat_instance, $survey_hash, $response_id, $completed)
    {
        if ($completed || !$project_id || $record === null || $record === '') return null;
        if ($instrument !== $this->getProjectSetting('interview-instrument', $project_id)) return null;
        $event = $this->interviewEvent($project_id, $event_id);
        if ($event === null) return null;
        if (!$this->isOwnParticipantLink((int)$project_id, (string)$record, (string)$instrument, (int)$event_id, (int)($repeat_instance ?: 1), (string)$survey_hash)) return null;
        if (($this->getHostValues($project_id, $record, $event)['nc_status'] ?? '') !== '1') return null;
        return false;
    }

    /**
     * Whether $hash is a participant link that REDCap made for this record's
     * response to this survey, event and instance: a Participant List row
     * (participant_email is not null; the public link's row has null).
     */
    private function isOwnParticipantLink($pid, $record, $form, $eventId, $instance, $hash)
    {
        if ($hash === '') return false;
        $q = $this->query(
            'select 1 from redcap_surveys_participants p
             join redcap_surveys s on s.survey_id = p.survey_id
             join redcap_surveys_response r on r.participant_id = p.participant_id
             where p.hash = ? and p.participant_email is not null and s.project_id = ? and s.form_name = ?
               and p.event_id = ? and r.record = ? and r.instance = ? limit 1',
            [$hash, $pid, $form, $eventId, $record, $instance]
        );
        return (bool)$q->fetch_assoc();
    }

    /**
     * Whether this REDCap has a change that the module has proposed to
     * REDCap. The module uses the change where REDCap has it and keeps its
     * own workaround where it does not. Framework methods and core classes
     * are found by name. A hook is found in the core page that calls it,
     * because the REDCap version does not tell (a release would name the
     * first version that ships it instead).
     */
    private function redcapHas($change)
    {
        static $hooks = [];
        return match ($change) {
            'importDataDictionaryToDraft', 'markSurveyResponseStarted', 'deleteFile', 'deleteFileVersion' => method_exists($this->framework, $change),
            'setFormRepeating', 'canSetFormRepeating', 'copyFormRights' => method_exists(\ExternalModules\Project::class, $change),
            'sendDownloadRangeHeaders' => method_exists(\Files::class, $change),
            '@CREATE-RECORD-ON-OPEN' => isset(\Form::getActionTags()[$change]),
            'redcap_module_survey_requires_return_code' => $hooks[$change] ??= str_contains((string)file_get_contents(APP_PATH_DOCROOT . 'Surveys/index.php'), "'$change'"),
        };
    }

    /**
     * Proposed hook (not in REDCap yet; see
     * redcap_module_survey_settings_saved in the External Module framework's
     * hooks.md): an instrument's survey settings were saved. When the
     * interview survey no longer lets respondents return without a code, the
     * partial-response marks are cleared at once, as the unmark-partial API
     * action does by hand. Not needed where REDCap has
     * redcap_module_survey_requires_return_code: the participant's own link
     * then reopens a marked interview without a code.
     */
    public function redcap_module_survey_settings_saved($project_id, $instrument)
    {
        if (!$project_id || $this->redcapHas('redcap_module_survey_requires_return_code')) return;
        $pid = (int)$project_id;
        $host = (string)$this->getProjectSetting('interview-instrument', $pid);
        if ($host === '' || (string)$instrument !== $host) return;
        $survey = $this->surveySettings($pid, $host);
        if (!$survey || ((int)$survey['save_and_return'] === 1 && (int)$survey['save_and_return_code_bypass'] === 1)) return;
        try {
            $this->unmarkPartial($pid, false);
        } catch (\Throwable $e) {
            // The unmark-partial API action does the same by hand.
        }
    }

    /**
     * Without either proposed hook: a participant link that opens the interview
     * survey while it requires a return code clears this participant's
     * partial-response mark before REDCap checks for a code (Surveys/index.php
     * asks for one only when first_submit_time is set). This hook runs in
     * REDCap's project initialisation, before that check.
     */
    public function redcap_every_page_before_render($project_id)
    {
        if (!$project_id || !defined('PAGE') || PAGE !== 'surveys/index.php') return;
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET' || !isset($_GET['s'])) return;
        try {
            $pid = (int)$project_id;
            $host = (string)$this->getProjectSetting('interview-instrument', $pid);
            if ($host === '') return;
            $survey = $this->surveySettings($pid, $host);
            if (!$survey || ((int)$survey['save_and_return'] === 1 && (int)$survey['save_and_return_code_bypass'] === 1)) return;
            if ($this->redcapHas('redcap_module_survey_requires_return_code')) return;
            $row = $this->query(
                'select r.record from redcap_surveys_participants p join redcap_surveys_response r on r.participant_id = p.participant_id
                 where p.hash = ? and p.survey_id = ? and r.completion_time is null and r.first_submit_time is not null limit 1',
                [(string)$_GET['s'], (int)$survey['survey_id']]
            )->fetch_assoc();
            if ($row) $this->unmarkPartial($pid, false, (string)$row['record']);
        } catch (\Throwable $e) {
            // Never break REDCap's survey page.
        }
    }

    /**
     * Display only: an interview in progress is shown as a partial response
     * (REDCap's own orange icon, titled "Network Canvas interview in
     * progress") for the interview instrument on the Participant List, the
     * Record Status Dashboard and the record home page. In a REDCap without
     * the proposed hook redcap_module_survey_requires_return_code, unless the
     * survey allows returning without a code, the module does not mark the
     * response as partial (see markResponseStarted), so REDCap itself shows
     * these interviews as not started. Nothing in REDCap's data changes: exports,
     * reports, the dashboard's status filters and the invitation dialog's
     * "responded" choices still see a response that has not been started.
     * The script changes an icon only where it finds the link and the icon it
     * expects, so a changed page shows nothing rather than breaking.
     */
    public function redcap_every_page_top($project_id)
    {
        if (!$project_id || !defined('PAGE')) return;
        $this->migrateLegacyProgressSafely($project_id);
        // Architect's part: user rights on new nc_ instruments and the
        // warning on REDCap's design pages (ArchitectTrait.php).
        $this->archEveryPageTop($project_id);
        $pages = ['Surveys/invite_participants.php', 'DataEntry/record_status_dashboard.php', 'DataEntry/record_home.php'];
        if (!in_array(PAGE, $pages, true)) return;
        try {
            $host = (string)$this->getProjectSetting('interview-instrument', $project_id);
            if ($host === '') return;
            $records = $this->recordsInProgress((int)$project_id);
            if (!$records) return;
            $cfg = json_encode([
                'form' => $host,
                'records' => array_values($records),
                'icon' => APP_PATH_IMAGES . 'circle_orange_tick.png',
                'title' => 'Network Canvas interview in progress',
            ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
            echo <<<HTML
<script>
(function () {
  try {
    var cfg = {$cfg};
    var inProgress = {};
    // "record|event_id" in a longitudinal project (each wave has its own
    // interview), "record|*" otherwise.
    cfg.records.forEach(function (r) { inProgress[String(r)] = true; });
    var notStarted = /\/(circle_red|circle_gray|circle_yellow|stop_gray)\.png(\?|$)/;
    function mark(root) {
      var links = root.querySelectorAll('a[href*="DataEntry/index.php"]');
      for (var i = 0; i < links.length; i++) {
        try {
          var a = links[i];
          var q = new URL(a.getAttribute('href'), location.href).searchParams;
          if (q.get('page') !== cfg.form || !(inProgress[q.get('id') + '|*'] || inProgress[q.get('id') + '|' + q.get('event_id')])) continue;
          var img = a.querySelector('img');
          if (!img || img.hasAttribute('data-nc-marker') || !notStarted.test(img.getAttribute('src') || '')) continue;
          img.setAttribute('src', cfg.icon);
          img.setAttribute('alt', cfg.title);
          img.setAttribute('title', cfg.title);
          img.setAttribute('data-nc-marker', 'in-progress');
        } catch (e) {}
      }
    }
    function start() {
      mark(document);
      // Parts of these pages are drawn after load.
      var observer = new MutationObserver(function () { mark(document); });
      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(function () { observer.disconnect(); }, 15000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  } catch (e) {}
})();
</script>
HTML;
        } catch (\Throwable $e) {
            // Display only: never break REDCap's page.
        }
    }

    /** migrateLegacyProgress(), which must never break the request that runs it. */
    private function migrateLegacyProgressSafely($project_id)
    {
        try {
            $this->migrateLegacyProgress($project_id);
        } catch (\Throwable $e) {
            // Tried again on the next request.
        }
    }

    /** Records whose interview is in progress, limited to the user's data access group. */
    private function recordsInProgress($pid)
    {
        $table = \REDCap::getDataTable($pid);
        $user = defined('USERID') ? USERID : null;
        $group = $user ? ((\REDCap::getUserRights($user)[$user]['group_id'] ?? '') ?: '') : '';
        $longitudinal = (new \Project($pid))->longitudinal;
        $sql = "select distinct d.record, d.event_id from $table d where d.project_id = ? and d.field_name = ? and d.value = ?";
        $params = [$pid, self::HOST_FIELDS['status'], '1'];
        if ($group !== '') {
            $sql .= " and exists (select 1 from $table g where g.project_id = d.project_id and g.record = d.record and g.field_name = '__GROUPID__' and g.value = ?)";
            $params[] = (string)$group;
        }
        $q = $this->query($sql . ' limit 5000', $params);
        $out = [];
        while ($r = $q->fetch_assoc()) $out[] = (string)$r['record'] . '|' . ($longitudinal ? (string)$r['event_id'] : '*');
        return array_values(array_unique($out));
    }

    /* ------------------------------------------------------------ events */

    /**
     * The event that an interview belongs to. In a longitudinal project each
     * event (wave) where the interview instrument is designated has its own
     * interview, and the event comes from REDCap's trusted context (the
     * survey link or the data entry page). Otherwise the project's only event.
     * Null when a longitudinal context names no event, or an event where the
     * interview instrument is not designated.
     */
    private function interviewEvent($pid, $eventId)
    {
        $Proj = new \Project($pid);
        if (!$Proj->longitudinal) return (int)$Proj->firstEventId;
        $eventId = (int)$eventId;
        $host = (string)$this->getProjectSetting('interview-instrument', $pid);
        if (!$eventId || !in_array($host, $Proj->eventsForms[$eventId] ?? [], true)) return null;
        return $eventId;
    }

    /**
     * The event as the browser's encrypted copy (journalKey) and the log
     * entries of earlier versions of the module name it: only in a
     * longitudinal project.
     */
    private function progressEvent($pid, $event)
    {
        return (new \Project($pid))->longitudinal ? (string)$event : null;
    }

    /**
     * The waves of a longitudinal study: the events of the interview's arm
     * where the interview instrument is designated, in REDCap's event order.
     * `wave` is the event's position (1 for the first), and `previous` is the
     * most recent earlier wave whose interview is finished.
     */
    private function waveInfo($pid, $record, $event)
    {
        $Proj = new \Project($pid);
        if (!$Proj->longitudinal || !$event) return null;
        $host = (string)$this->getProjectSetting('interview-instrument', $pid);
        $arm = $Proj->eventInfo[$event]['arm_num'] ?? null;
        $waves = [];
        foreach ($Proj->eventInfo as $id => $info) {
            if ($info['arm_num'] !== $arm || !in_array($host, $Proj->eventsForms[$id] ?? [], true)) continue;
            $waves[] = (int)$id;
        }
        $position = array_search((int)$event, $waves, true);
        if ($position === false) return null;
        $names = $Proj->getUniqueEventNames();
        $previous = null;
        for ($i = $position - 1; $i >= 0; $i--) {
            if (($this->getHostValues($pid, $record, $waves[$i])['nc_status'] ?? '') === '2') {
                $previous = ['eventId' => $waves[$i], 'eventName' => $names[$waves[$i]] ?? '', 'label' => $Proj->eventInfo[$waves[$i]]['name'] ?? '', 'wave' => $i + 1];
                break;
            }
        }
        return [
            'wave' => $position + 1,
            'eventId' => (int)$event,
            'eventName' => $names[$event] ?? '',
            'label' => $Proj->eventInfo[$event]['name'] ?? '',
            'previous' => $previous,
        ];
    }

    /**
     * The record's fields on the previous wave's `nc_` instruments (the flat
     * export shape), from which the interview builds the roster of the people
     * named in that wave. The record fields are used rather than the network
     * file, so corrections made in REDCap after that interview are included.
     */
    private function previousWave($pid, $record, $event, $t0)
    {
        $info = $this->waveInfo($pid, $record, $event);
        if (!$info || !$info['previous']) return ['wave' => $info, 'rows' => [], 'ms' => $this->ms($t0)];
        $Proj = new \Project($pid);
        $fields = [$Proj->table_pk];
        foreach ($Proj->forms as $form => $f) {
            if (!str_starts_with($form, 'nc_')) continue;
            foreach (array_keys($f['fields']) as $field) $fields[] = $field;
        }
        $json = \REDCap::getData([
            'project_id' => $pid, 'return_format' => 'json', 'records' => [(string)$record],
            'events' => [$info['previous']['eventId']], 'fields' => array_values(array_unique($fields)),
        ]);
        return ['wave' => $info, 'rows' => json_decode($json, true) ?: [], 'ms' => $this->ms($t0)];
    }

    /* --------------------------------------------------------- page glue */

    private function inject($pid, $record, $mode, $instrument, $eventId = null)
    {
        $event = $this->interviewEvent($pid, $eventId);
        if ($event === null) {
            echo '<div class="alert alert-danger" style="margin:20px">The Network Canvas interview cannot run in this event.</div>';
            return;
        }
        $this->initializeJavascriptModuleObject();
        $jsmo = $this->getJavascriptModuleObjectName();
        // nc_status choices (host/src/redcap/hostFields.ts): 0 not started, 1 in progress, 2 finished.
        // Mapped through literals so that nothing from the stored value reaches the page.
        $status = ['0' => '0', '1' => '1', '2' => '2'][(string)($this->getHostValues($pid, $record, $event)['nc_status'] ?? '')] ?? '';
        $survey = $this->surveySettings($pid, $instrument);
        // The same endpoint and signed context as jsmo.ajax(), so progress saves
        // can be sent with fetch({keepalive}) when the page is closing.
        $ajax = $this->getAjaxSettings();
        $cfg = [
            'mode' => $mode,
            'record' => $record,
            'recordIdField' => \REDCap::getRecordIdField(),
            'hostInstrument' => $instrument,
            'appUrl' => $this->getUrl('app/index.html', $mode === 'survey'),
            'status' => $status,
            'saveAndReturn' => $mode === 'survey' && $survey && (int)$survey['save_and_return'] === 1,
            // Save & Return Later that gives the participant a return code
            // (REDCap's default), and whether REDCap knows an email address
            // to send the link to (it then sends it by itself).
            'returnCode' => $mode === 'survey' && $survey && (int)$survey['save_and_return'] === 1 && (int)$survey['save_and_return_code_bypass'] !== 1,
            'emailKnown' => $mode === 'survey' && $this->participantEmailKnown($pid, $record),
            'transport' => [
                'endpoint' => $ajax['endpoint'],
                'verification' => $ajax['verification'],
                'csrfToken' => $this->getCSRFToken(),
            ],
        ];
        $cfgJson = json_encode($cfg, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
        $hostJs = file_get_contents(__DIR__ . '/host.js');
        echo <<<HTML
<style>
  #nc-frame { position: fixed; inset: 0; width: 100vw; height: 100vh; border: 0; z-index: 2147483000; background: #1f1d45; }
  body.nc-open { overflow: hidden !important; }
  body.nc-survey #pagecontainer, body.nc-survey #footer, body.nc-survey .survey-tagline { visibility: hidden; }
  #nc-launch { margin: 12px 0; padding: 14px; border: 1px solid #8a6; background: #f4f9ef; border-radius: 6px; }
  /* The module's fields are @READONLY, but REDCap 17.3 leaves the "Now" button and the calendar of a read-only datetime field working. */
  tr[sq_id^="nc_"] .today-now-btn, tr[sq_id^="nc_"] .ui-datepicker-trigger { display: none !important; }
</style>
<script>
(function () {
  var jsmo = {$jsmo};
  var cfg = {$cfgJson};
  {$hostJs}
})();
</script>
HTML;
    }

    /**
     * The module settings were saved (a protocol file may have been uploaded
     * in the dialog): import it now, so that its API keys are encrypted at
     * once rather than on the next interview or Architect request.
     */
    public function redcap_module_save_configuration($project_id)
    {
        if (!$project_id) return;
        try {
            $this->resMigrate((int)$project_id);
        } catch (\Throwable $e) {
            // Tried again on the next request that loads the protocol.
        }
    }

    /* -------------------------------------------------------- ajax entry */

    public function redcap_module_ajax($action, $payload, $project_id, $record, $instrument, $event_id, $repeat_instance, $survey_hash, $response_id, $survey_queue_hash, $page, $page_full, $user_id, $group_id)
    {
        $t0 = microtime(true);
        $this->migrateLegacyProgressSafely($project_id);
        if (str_starts_with((string)$action, 'architect-')) return $this->architectAjax($action, $payload, $project_id, $user_id);
        if (str_starts_with((string)$action, 'export-')) return $this->exportAjax($action, $payload, $project_id, $user_id);
        $host = $this->getProjectSetting('interview-instrument', $project_id);
        // Trusted context only: the framework decrypts it from the page that
        // initialised the module object. The payload never names the record.
        if ($record === null || $record === '' || str_starts_with((string)$record, self::TEMP_RECORD_PREFIX)) {
            return ['error' => 'No saved record in this context.'];
        }
        if ($instrument !== null && $instrument !== '' && $instrument !== $host) {
            return ['error' => 'This page does not host the interview.'];
        }
        $mode = empty($survey_hash) ? 'data-entry' : 'survey';
        // Longitudinal: the event (wave) is part of REDCap's trusted context,
        // like the record, and every action reads and writes that event only.
        $event = $this->interviewEvent($project_id, $event_id);
        if ($event === null) return ['error' => 'The interview cannot run in this event.'];
        if ($mode === 'data-entry') {
            $err = $this->checkUserCanEdit($project_id, $user_id, $record, $host);
            if ($err) return ['error' => $err];
        } elseif ($action !== 'load' && $action !== 'get-protocol' && ($this->getHostValues($project_id, $record, $event)['nc_status'] ?? '') === '2') {
            return ['error' => 'This interview is already finished.'];
        }

        switch ($action) {
            case 'get-protocol':
                return $this->protocolPayload($project_id, $t0, 'stages', $survey_hash);
            case 'load':
                return $this->load($project_id, $record, $event, $t0);
            case 'previous-wave':
                return $this->previousWave($project_id, $record, $event, $t0);
            case 'save-progress':
                $res = $this->saveInterview($project_id, $record, $event, $host, $mode, $user_id, $payload, false, $t0);
                if ($mode === 'survey' && !empty($res['ok']) && empty($res['ignored'])) {
                    $res['surveyResponse'] = $this->markResponseStarted($project_id, $record, $host, $event_id, $repeat_instance, $response_id);
                }
                return $res;
            case 'finish':
                return $this->saveInterview($project_id, $record, $event, $host, $mode, $user_id, $payload, true, $t0);
        }
        return ['error' => 'Unknown action'];
    }

    /**
     * The protocol that interviews use: protocol.json as text, the REDCap
     * name parts and a signed address for each resource (ResourceTrait.php).
     * The resources are fetched one by one, only when a stage shows them.
     */
    private function protocolPayload($pid, $t0, $keys = 'stages', $surveyHash = null)
    {
        try {
            // API keys: interviews get the keys that a stage uses (a map
            // token); the export page gets none (SecretTrait.php).
            return $this->resPayload($pid, $t0, $keys, $surveyHash);
        } catch (\Throwable $e) {
            return ['error' => 'The protocol could not be loaded: ' . $e->getMessage()];
        }
    }

    /* ------------------------------------------------------- module API */

    // Scripted setup only: the module settings dialog does the same by hand.
    public function redcap_module_api($action, $payload, $project_id, $user_id, $format, $returnFormat, $csvDelim)
    {
        if ($action !== 'upload-protocol' && $action !== 'unmark-partial') return $this->apiErrorResponse('unknown action', 400);
        $rights = \REDCap::getUserRights($user_id)[$user_id] ?? null;
        if (!$rights || empty($rights['design'])) return $this->apiErrorResponse('Project Design rights required', 403);
        if ($action === 'unmark-partial') return $this->apiJsonResponse($this->unmarkPartial((int)$project_id, !empty($payload['dry_run'])));
        $f = $payload['protocol'] ?? null;
        if (!$f || !is_uploaded_file($f['tmp_name'])) return $this->apiErrorResponse('no file', 400);
        $tmp = $this->createTempFile();
        copy($f['tmp_name'], $tmp);
        // API keys are encrypted before the file is stored (SecretTrait.php).
        $this->secSealNetcanvasFile((int)$project_id, $tmp);
        $docId = \REDCap::storeFile($tmp, $project_id, $f['name']);
        $this->setProjectSetting('protocol-file', (string)$docId, $project_id);
        // Imported now, so that the file's API keys are encrypted at once.
        $this->resMigrate((int)$project_id);
        return $this->apiJsonResponse(['doc_id' => (int)$this->getProjectSetting('protocol-file', $project_id)]);
    }

    /**
     * Clears the partial-response marks that markResponseStarted() set while
     * the interview survey let respondents return without a code. Such a
     * participant was never shown a return code, so once the survey requires
     * one, REDCap would ask them for a code that they do not have. A response
     * is changed only while it is still partial and its first_submit_time is
     * still the time that the module logged when it set the mark (the same
     * REDCap request writes both); a response that REDCap itself has marked
     * since then is left as it is. The record's data and the interview's
     * progress do not change, and each change is written to the project's
     * Logging page.
     *
     * @return array{unmarked: string[], kept: string[]}
     */
    private function unmarkPartial($pid, $dryRun, $onlyRecord = null)
    {
        $host = (string)$this->getProjectSetting('interview-instrument', $pid);
        $survey = $this->surveySettings($pid, $host);
        if (!$survey) return ['unmarked' => [], 'kept' => [], 'note' => 'the interview instrument is not a survey'];
        $log = $this->getProject($pid)->getLogTable();
        $sql = "select pk, ts from $log where project_id = ? and description = 'Network Canvas interview started'";
        $params = [$pid];
        if ($onlyRecord !== null) {
            $sql .= ' and pk = ?';
            $params[] = (string)$onlyRecord;
        }
        $q = $this->query("$sql order by log_event_id", $params);
        $marks = [];
        while ($r = $q->fetch_assoc()) $marks[(string)$r['pk']][] = \DateTime::createFromFormat('YmdHis', (string)$r['ts'])->format('Y-m-d H:i:s');
        $out = ['unmarked' => [], 'kept' => []];
        foreach ($marks as $record => $times) {
            $q = $this->query(
                'select r.response_id, r.first_submit_time, p.event_id, r.instance from redcap_surveys_response r
                 join redcap_surveys_participants p on p.participant_id = r.participant_id
                 where p.survey_id = ? and r.record = ? and r.completion_time is null and r.first_submit_time is not null',
                [(int)$survey['survey_id'], (string)$record]
            );
            while ($r = $q->fetch_assoc()) {
                if (!in_array((string)$r['first_submit_time'], $times, true)) { $out['kept'][] = (string)$record; continue; }
                $out['unmarked'][] = (string)$record;
                if ($dryRun) continue;
                $this->query('update redcap_surveys_response set first_submit_time = null where response_id = ? and completion_time is null and first_submit_time = ?', [(int)$r['response_id'], $r['first_submit_time']]);
                \REDCap::logEvent('Network Canvas: partial survey response mark cleared', 'The interview survey now requires a return code, and this participant was never shown one. The interview stays in progress.', null, (string)$record, (int)$r['event_id'], $pid);
            }
        }
        return $out;
    }

    /* ---------------------------------------------------------- progress */

    private function journalKey($pid, $record, $event = null)
    {
        // A per-record key for the browser's encrypted write-ahead copy. Only a
        // page that REDCap has let into this record's interview receives it.
        // Longitudinal: one key per event, so one wave's copy is never
        // offered to another wave's interview.
        $ev = $this->progressEvent($pid, $event);
        $id = $ev === null ? "nc-journal|$pid|$record" : "nc-journal|$pid|$record|$ev";
        return base64_encode(hash_hmac('sha256', $id, $GLOBALS['salt'] . '|' . $this->PREFIX, true));
    }

    /**
     * The interview as the record stores it: the module's host fields, the
     * session in the network file (nc_network), and the revision, writer and
     * change number of the save that wrote the file. The session is returned
     * only when it is the session that the record names.
     *
     * The session is decoded into PHP objects, not arrays, so that an empty
     * object ({}, such as an edge's attributes) is still {} when it is sent
     * to the browser.
     *
     * @return array{host: array, progress: array|null, revision: int, writer: ?string, seq: int, error?: string}
     */
    private function storedInterview($pid, $record, $event)
    {
        $host = $this->getHostValues($pid, $record, $event);
        $out = ['host' => $host, 'progress' => null, 'revision' => 0, 'writer' => null, 'seq' => 0, 'finish' => null];
        $sessionId = (string)($host['nc_session_id'] ?? '');
        $docId = (string)($host['nc_network'] ?? '');
        if ($docId !== '') {
            $file = ctype_digit($docId) ? \REDCap::getFile((int)$docId) : false;
            $data = is_array($file) ? json_decode((string)$file[2]) : null;
            if (!is_object($data)) {
                $out['error'] = 'The saved interview (the network file in nc_network) could not be read.';
                return $out;
            }
            if (isset($data->progress) && is_object($data->progress)) {
                $p = $data->progress;
                $out['revision'] = (int)($p->revision ?? 0);
                $out['writer'] = isset($p->writer) ? (string)$p->writer : null;
                $out['seq'] = (int)($p->seq ?? 0);
                if ($sessionId !== '' && isset($data->session->id) && (string)$data->session->id === $sessionId) {
                    $out['progress'] = [
                        'version' => 2,
                        'protocolHash' => (string)($p->protocolHash ?? ''),
                        'step' => (int)($p->step ?? 0),
                        'snapshot' => $data->session,
                    ];
                }
            }
            // A network file written at the finish by an earlier version of
            // the module has no `progress`.
            if (isset($data->finish) && is_object($data->finish)) $out['finish'] = $data->finish;
        }
        return $out;
    }

    /**
     * Earlier versions of the module kept an unfinished interview in a module
     * log entry (LEGACY_PROGRESS_LOG) rather than in the record, so deleting
     * the record, user rights and data access groups did not cover the
     * participant's answers. The first module request or project page after
     * the upgrade moves each such interview into its record: the session goes
     * into the network file (nc_network), from which the interview resumes,
     * and the interview's fields are written at the participant's next save.
     * Then every entry is removed, including the entries of records that no
     * longer exist. A project setting records that this was done. An entry
     * whose record could not be written (for example, a locked record) is
     * kept, and the move is tried again on a later request.
     */
    private function migrateLegacyProgress($pid)
    {
        $pid = (int)$pid;
        if (!$pid || $this->getProjectSetting(self::LEGACY_MOVED_SETTING, $pid)) return;
        // One request per project does it. Another request waits for it, so
        // that an interview never loads before its entry has been moved.
        $name = "nc-legacy-progress-$pid";
        $got = $this->query('select get_lock(?, 10) as l', [$name])->fetch_assoc()['l'] ?? 0;
        if ((int)$got !== 1) return;
        try {
            if ($this->getProjectSetting(self::LEGACY_MOVED_SETTING, $pid)) return;
            $Proj = new \Project($pid);
            $q = $this->queryLogs(
                'select log_id, record, nc_event, revision, writer, seq, session_id, progress where project_id = ? and message = ? order by log_id desc',
                [$pid, self::LEGACY_PROGRESS_LOG]
            );
            $latest = [];
            while ($r = $q->fetch_assoc()) $latest[$r['record'] . '|' . $r['nc_event']] ??= $r;
            $moved = 0;
            $kept = [];
            foreach ($latest as $row) {
                $record = (string)$row['record'];
                $event = $Proj->longitudinal ? (int)$row['nc_event'] : (int)$Proj->firstEventId;
                // The record's lock, as for a save, so that a save running at
                // the same moment is not overwritten.
                $done = $this->withLock($pid, $record, fn() => $this->moveLegacyEntry($Proj, $record, $event, $row), $event);
                if ($done === 'moved') $moved++;
                elseif ($done !== 'dropped') $kept[] = (int)$row['log_id'];
            }
            if ($kept) {
                $this->removeLogs('project_id = ? and message = ? and log_id not in (' . implode(',', array_fill(0, count($kept), '?')) . ')', array_merge([$pid, self::LEGACY_PROGRESS_LOG], $kept));
            } else {
                $this->removeLogs('project_id = ? and message = ?', [$pid, self::LEGACY_PROGRESS_LOG]);
                $this->setProjectSetting(self::LEGACY_MOVED_SETTING, date('Y-m-d H:i:s'), $pid);
            }
            if ($latest) $this->log('Network Canvas: unfinished interviews moved into records', ['project_id' => $pid, 'moved' => $moved, 'kept' => count($kept), 'entries' => count($latest)]);
        } finally {
            $this->query('select release_lock(?)', [$name]);
        }
    }

    /**
     * Moves one log entry's interview into its record, when the record still
     * exists, names the entry's session as its unfinished interview, and has
     * no network file yet (a file means that this version of the module has
     * already saved a newer state).
     *
     * @return string 'moved' | 'dropped' (nothing to move) | 'failed'
     */
    private function moveLegacyEntry($Proj, $record, $event, $row)
    {
        $pid = (int)$Proj->project_id;
        if (!\Records::recordExists($pid, $record)) return 'dropped';
        if ($Proj->longitudinal && !isset($Proj->eventInfo[$event])) return 'dropped';
        $host = $this->getHostValues($pid, $record, $event);
        if (($host['nc_status'] ?? '') !== '1' || ($host['nc_network'] ?? '') !== '') return 'dropped';
        if (($host['nc_session_id'] ?? '') === '' || (string)$row['session_id'] !== $host['nc_session_id']) return 'dropped';
        // Decoded into objects, so that an empty object ({}) stays {}.
        $progress = json_decode((string)$row['progress']);
        if (!is_object($progress) || !isset($progress->snapshot) || !is_object($progress->snapshot)) return 'dropped';
        $networkJson = json_encode([
            'format' => 'network-canvas-session/1',
            'protocol' => (string)($host['nc_protocol'] ?? ''),
            'moduleVersion' => $this->VERSION,
            'runtimeVersion' => $this->runtimeVersion(),
            'progress' => [
                'revision' => (int)$row['revision'],
                'writer' => (string)$row['writer'],
                'seq' => (int)$row['seq'],
                'step' => (int)($progress->step ?? 0),
                'protocolHash' => (string)($progress->protocolHash ?? ''),
                'unloading' => false,
            ],
            'finish' => null,
            'session' => $progress->snapshot,
        ]);
        if ($networkJson === false) return 'failed';
        $doc = $this->storeJson($pid, $networkJson, $Proj->longitudinal ? "nc-network-$record-" . $Proj->getUniqueEventNames($event) . '.json' : "nc-network-$record.json");
        if (!$doc) return 'failed';
        $res = $this->save($pid, [[$Proj->table_pk => $record, self::HOST_FIELDS['network'] => (string)$doc]], $event);
        if (!empty($res['errors'])) {
            $this->discardFile($pid, $doc);
            return 'failed';
        }
        return 'moved';
    }

    private function load($pid, $record, $event, $t0)
    {
        $stored = $this->storedInterview($pid, $record, $event);
        if (isset($stored['error'])) return ['error' => $stored['error']];
        $sessionId = (string)($stored['host']['nc_session_id'] ?? '');
        if ($sessionId === '' && ($stored['host']['nc_status'] ?? '') !== '2') $sessionId = $this->assignSessionId($pid, $record, $event);
        return [
            'status' => $stored['host']['nc_status'] ?? '0',
            // The ID of the record's interview session. A record without one
            // gets one here, before the browser writes its encrypted copy:
            // the copy names the session, so a copy written for a record that
            // was then deleted is never recovered into a record that was
            // created again with the same record ID (it gets a new session).
            'sessionId' => $sessionId,
            'progress' => $stored['progress'],
            'revision' => $stored['revision'],
            'writer' => $stored['writer'],
            'seq' => $stored['seq'],
            'journalKey' => $this->journalKey($pid, $record, $event),
            'hostValues' => $stored['host'],
            // A finished interview opens in its completed state, at the
            // finish stage that ended it (an interview finished by an earlier
            // version has no finish time in its session).
            'finished' => ($stored['host']['nc_status'] ?? '') === '2' ? [
                'finishTime' => ($ts = strtotime((string)($stored['host']['nc_finished'] ?? ''))) ? date('c', $ts) : null,
                'stageId' => isset($stored['finish']->stageId) && is_string($stored['finish']->stageId) ? $stored['finish']->stageId : null,
            ] : null,
            // Longitudinal only: which wave this is, and the latest earlier
            // wave with a finished interview (null otherwise).
            'wave' => $this->waveInfo($pid, $record, $event),
            'ms' => $this->ms($t0),
        ];
    }

    /** A random (version 4) UUID, in the form that the interview's session IDs have. */
    private function uuid()
    {
        $b = random_bytes(16);
        $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
        $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }

    /**
     * Gives a record without an interview session the ID of its next
     * session (nc_session_id), under the record's lock. Returns the record's
     * session ID, or '' if it cannot be stored (for example, in a locked
     * record), in which case the browser keeps no recoverable copy.
     */
    private function assignSessionId($pid, $record, $event)
    {
        $res = $this->withLock($pid, $record, function () use ($pid, $record, $event) {
            $current = (string)($this->getHostValues($pid, $record, $event)['nc_session_id'] ?? '');
            if ($current !== '') return ['id' => $current];
            $Proj = new \Project($pid);
            if ($this->lockedReason($Proj, $record, $event, $this->getProjectSetting('interview-instrument', $pid))) return ['id' => ''];
            $id = $this->uuid();
            $saved = $this->save($pid, [[$Proj->table_pk => (string)$record, self::HOST_FIELDS['sessionId'] => $id]], $event);
            return ['id' => empty($saved['errors']) ? $id : ''];
        }, $event);
        return (string)($res['id'] ?? '');
    }

    /**
     * Who may write. The window that wrote last may keep writing (its own
     * writes are ordered by `seq`, so a late, older one is ignored). Any other
     * window must have seen the latest revision; otherwise it was opened before
     * someone else saved, and its writes are refused.
     *
     * @return string 'accept' | 'ignore' | 'conflict'
     */
    private function checkWriter($stored, $writer, $seq, $base)
    {
        if ($stored['writer'] !== null && $stored['writer'] === $writer) return $seq > $stored['seq'] ? 'accept' : 'ignore';
        return $base === $stored['revision'] ? 'accept' : 'conflict';
    }

    private function withLock($pid, $record, $fn, $event = null)
    {
        $name = "nc-progress-$pid-$record" . ($event ? "-$event" : '');
        $got = $this->query('select get_lock(?, 10) as l', [$name])->fetch_assoc()['l'] ?? 0;
        if ((int)$got !== 1) return ['error' => 'The interview is busy. Please try again.'];
        try {
            return $fn();
        } finally {
            $this->query('select release_lock(?)', [$name]);
        }
    }

    /**
     * A save point (at the end of a stage, when the page closes, or after a
     * minute without changes) or the finish. Both write the whole interview
     * into the record (writeInterview); they differ only in nc_status and the
     * finish fields.
     */
    private function saveInterview($pid, $record, $event, $host, $mode, $user_id, $payload, $finished, $t0)
    {
        $writer = (string)($payload['writer'] ?? '');
        $seq = (int)($payload['seq'] ?? 0);
        $base = (int)($payload['revision'] ?? -1);
        // A window that resumed on the Finish stage and changed nothing has not
        // saved yet, so it finishes with seq 0. Its revision must still match.
        if (!preg_match('/^[0-9a-f-]{36}$/', $writer) || $seq < ($finished ? 0 : 1)) return ['error' => 'Bad save payload.'];

        return $this->withLock($pid, $record, function () use ($pid, $record, $event, $host, $mode, $user_id, $payload, $finished, $writer, $seq, $base, $t0) {
            $stored = $this->storedInterview($pid, $record, $event);
            if (isset($stored['error'])) return ['error' => $stored['error']];
            // A finished interview is never saved or finished again, so its
            // answers and finish time stay as they were at the finish.
            if (($stored['host']['nc_status'] ?? '') === '2') return ['error' => 'This interview is already finished.', 'finished' => true];
            // A window that was opened for a record that has since been
            // deleted (and perhaps created again with the same record ID), or
            // whose interview was started again, is refused like a window
            // that another writer overtook: the record must still exist, and
            // the session must be the record's. Every record gets its session
            // at its first load, before any save (assignSessionId), and a
            // record created again has none until it is loaded.
            $snapshot = json_decode($payload['snapshot'] ?? 'null', true);
            $incoming = is_array($snapshot) ? (string)($snapshot['id'] ?? '') : '';
            $current = (string)($stored['host']['nc_session_id'] ?? '');
            if (!\Records::recordExists($pid, $record, null, true) || $current === '' || $incoming !== $current) {
                $this->log('Network Canvas save refused', ['record' => $record, 'writer' => $writer, 'reason' => 'other-session']);
                return ['conflict' => true, 'revision' => $stored['revision'], 'ms' => $this->ms($t0)];
            }
            $verdict = $this->checkWriter($stored, $writer, $seq, $base);
            if ($verdict === 'conflict') {
                $this->log('Network Canvas save refused', ['record' => $record, 'writer' => $writer, 'base' => $base, 'current' => $stored['revision']]);
                return ['conflict' => true, 'revision' => $stored['revision'], 'ms' => $this->ms($t0)];
            }
            // A finish always carries the newest state of its window, so only
            // a window that lost to another writer is refused.
            if ($verdict === 'ignore' && !$finished) return ['ok' => true, 'ignored' => true, 'revision' => $stored['revision'], 'ms' => $this->ms($t0)];
            $revision = $stored['revision'] + 1;
            $res = $this->writeInterview($pid, $record, $event, $host, $mode, $user_id, $payload, $finished, $stored, [
                'revision' => $revision,
                'writer' => $writer,
                'seq' => $seq,
                'step' => (int)($payload['step'] ?? 0),
                'protocolHash' => (string)($payload['protocolHash'] ?? ''),
                'unloading' => !empty($payload['unloading']),
            ], $t0);
            if (empty($res['ok'])) return $res;
            return $res + ['revision' => $revision];
        }, $event);
    }

    /**
     * Writes the whole interview into the record: the storage design's rows
     * (ego fields, and the nc_node_* and nc_edge_* instances), the session in
     * a new network file (nc_network), and the module's host fields. Called
     * with the record's lock held.
     *
     * @param array $stored what the record contained before (storedInterview)
     * @param array $progress the network file's `progress`: revision, writer, seq, step, protocolHash
     */
    private function writeInterview($pid, $record, $event, $host, $mode, $user_id, $payload, $finished, $stored, $progress, $t0)
    {
        $timings = [];
        $snapshot = json_decode($payload['snapshot'] ?? 'null', true);
        $rows = json_decode($payload['rows'] ?? 'null', true);
        $finish = $finished ? ($payload['finish'] ?? []) : null;
        if (!is_array($snapshot) || !isset($snapshot['id']) || !is_array($rows)) return ['error' => 'Bad save payload.'];

        // 1. Nothing is changed in a locked record (REDCap::saveData would
        //    refuse the values, but the instances in step 4 would already be
        //    deleted).
        $Proj = new \Project($pid);
        $pk = $Proj->table_pk;
        $locked = $this->lockedReason($Proj, $record, $event, $host);
        if ($locked) return ['error' => $locked, 'locked' => true];

        // 2. Validate the design's rows against the project's metadata.
        [$rows, $problems, $instances] = $this->validateRows($Proj, $record, $host, $rows, $event);
        if ($problems) return ['error' => 'The data dictionary does not match the protocol.', 'problems' => array_slice($problems, 0, 20)];
        [$rows, $fitNotes] = $this->fitValidation($Proj, $rows);
        $timings['validate'] = $this->ms($t0);

        // 3. The full network first, so nothing is lost if a later step fails.
        //    `progress` lets the interview resume from this file, and lets the
        //    next save check that its window has seen this one.
        $network = [
            'format' => 'network-canvas-session/1',
            'protocol' => $payload['protocolLabel'] ?? '',
            'moduleVersion' => $this->VERSION,
            'runtimeVersion' => $this->runtimeVersion(),
            'progress' => $progress,
            'finish' => $finish,
            'session' => '__NC_SESSION__',
        ];
        // The session is stored as the browser sent it: decoding it into PHP
        // arrays and encoding it again turns every empty object ({}, such as
        // an edge's attributes) into [], which the exporter refuses.
        $networkJson = str_replace('"__NC_SESSION__"', (string)$payload['snapshot'], json_encode($network));
        $networkDoc = $this->storeJson($pid, $networkJson, $Proj->longitudinal ? "nc-network-$record-" . $Proj->getUniqueEventNames($event) . '.json' : "nc-network-$record.json");
        if (!$networkDoc) return ['error' => 'The network file could not be stored.'];
        $timings['networkFile'] = $this->ms($t0);

        // 4. Remove repeat instances left over from an earlier, larger save
        //    (people who were removed from the interview since then).
        $deleted = $this->deleteExtraInstances($Proj, $record, $instances, $event);
        $timings['deleteExtra'] = $this->ms($t0);

        // 5. One saveData call: the design's rows, with the module's own host
        //    fields merged into the record's non-repeating row, which comes
        //    first.
        $hostRow = [$pk => (string)$record] + $this->hostValues([
            'status' => $finished ? '2' : '1',
            'sessionId' => (string)$snapshot['id'],
            'mode' => $mode === 'survey' ? 'self' : 'coproduced',
            'interviewer' => $mode === 'survey' ? '' : (string)$user_id,
            'started' => $this->localTime($snapshot['startTime'] ?? null),
            'finished' => $finished ? ($this->localTime($snapshot['finishTime'] ?? null) ?: date('Y-m-d H:i:s')) : '',
            'outcome' => $finished ? (string)($finish['outcome'] ?? '') : '',
            'protocol' => (string)($payload['protocolLabel'] ?? ''),
            'network' => (string)$networkDoc,
            'moduleVersion' => $this->VERSION,
            'runtimeVersion' => $this->runtimeVersion(),
        ]);
        if ($finished && $mode === 'data-entry') $hostRow["{$host}_complete"] = '2';
        $first = $hostRow;
        foreach ($rows as $i => $r) {
            if (isset($r['redcap_repeat_instrument'])) continue;
            $first = array_merge($r, $hostRow);
            unset($rows[$i]);
            break;
        }
        $first += $this->calcDependencies($Proj, $event, $first);
        array_unshift($rows, $first);
        $rows = array_values($rows);
        $res = $this->save($pid, $rows, $event);
        $timings['saveData'] = $this->ms($t0);
        if (!empty($res['errors'])) {
            $this->discardFile($pid, $networkDoc);
            return ['error' => 'saveData failed', 'detail' => $res['errors'], 'timings' => $timings];
        }

        // 6. The network file that this save replaced. A file written while
        //    the interview was in progress is only a working copy, like a
        //    page of a survey that has not been submitted, so it is marked
        //    for deletion (REDCap removes it from the server 30 days later).
        //    A finished interview's file is kept in REDCap's file version
        //    history.
        $previousDoc = (string)($stored['host']['nc_network'] ?? '');
        if ($previousDoc !== '' && $previousDoc !== (string)$networkDoc && ($stored['host']['nc_status'] ?? '') !== '2') {
            $this->discardNetworkVersion($pid, $record, $event, $previousDoc);
        }

        if ($finished) {
            if ($fitNotes) {
                \REDCap::logEvent('Network Canvas: values changed to match field validation', implode("\n", $fitNotes), null, (string)$record, $event, $pid);
            }
            $this->log('Network Canvas interview finished', [
                'record' => $record, 'mode' => $mode, 'rows' => count($rows), 'deleted_instances' => count($deleted),
                'ms' => $timings['saveData'],
            ]);
        }
        $values = [];
        foreach ($hostRow as $k => $v) if ($k !== $pk) $values[$k] = $v;
        return [
            'ok' => true,
            'rows' => count($rows),
            'deleted' => $deleted,
            'hostValues' => $values,
            'bytes' => strlen($networkJson),
            'timings' => $timings,
            'ms' => $this->ms($t0),
            'warnings' => array_merge((array)($payload['warnings'] ?? []), $fitNotes),
        ];
    }

    /**
     * Why the interview cannot be saved into this record now: the whole
     * record is locked, or the host instrument or an `nc_` instrument is
     * locked in this event. Null when nothing is locked.
     */
    private function lockedReason($Proj, $record, $event, $host)
    {
        $pid = (int)$Proj->project_id;
        $armId = (int)($Proj->eventInfo[$event]['arm_id'] ?? 0);
        if ($armId && $this->query('select 1 from redcap_locking_records where project_id = ? and record = ? and arm_id = ? limit 1', [$pid, (string)$record, $armId])->fetch_assoc()) {
            return 'This record is locked, so the interview cannot be saved.';
        }
        $row = $this->query(
            "select form_name from redcap_locking_data where project_id = ? and record = ? and event_id = ? and (form_name = ? or form_name like 'nc\\_%') limit 1",
            [$pid, (string)$record, (int)$event, (string)$host]
        )->fetch_assoc();
        if ($row) return 'The "' . $row['form_name'] . '" instrument of this record is locked, so the interview cannot be saved.';
        return null;
    }

    /**
     * REDCap::saveData recalculates only the calculated fields that depend
     * on a field in the first row of the data (REDCap 17.3; reported to
     * REDCap). The first row is the record's non-repeating row, so a
     * calculation that uses only fields of repeating nc_ instruments (the
     * people and relationships) would not be recalculated. Each such field is
     * named in the first row with a blank value: a repeating instrument's
     * field has no value in the non-repeating row, so the blank changes
     * nothing.
     *
     * @return array<string,string> fields to add to the first row
     */
    private function calcDependencies($Proj, $event, $first)
    {
        $used = [];
        foreach ($Proj->metadata as $m) {
            $misc = (string)($m['misc'] ?? '');
            if ($m['element_type'] !== 'calc' && !preg_match('/@CALC(TEXT|DATE)/', $misc)) continue;
            preg_match_all('/\[([a-z][a-z0-9_]*)(?:\([^)]*\))?(?::[a-z-]+)?\]/', (string)$m['element_enum'] . ' ' . $misc, $mm);
            foreach ($mm[1] as $f) $used[$f] = true;
        }
        $add = [];
        foreach (array_keys($used) as $f) {
            $meta = $Proj->metadata[$f] ?? null;
            if (!$meta || !str_starts_with((string)$meta['form_name'], 'nc_') || !$Proj->isRepeatingForm($event, $meta['form_name'])) continue;
            if ($Proj->longitudinal && !in_array($meta['form_name'], $Proj->eventsForms[$event] ?? [], true)) continue;
            $key = $f;
            if ($meta['element_type'] === 'checkbox') {
                $codes = array_keys(parseEnum($meta['element_enum']));
                if (!$codes) continue;
                $key = $f . '___' . \Project::getExtendedCheckboxCodeFormatted($codes[0]);
            }
            if (!array_key_exists($key, $first)) $add[$key] = '';
        }
        return $add;
    }

    /**
     * Marks a stored file that nothing refers to as deleted (REDCap deletes it
     * from the server 30 days later). With the framework's deleteFile, a file
     * that something still uses is kept, and the module log says why.
     */
    private function discardFile($pid, $docId)
    {
        if (!ctype_digit((string)$docId)) return;
        if ($this->redcapHas('deleteFile')) {
            try {
                $this->framework->deleteFile((int)$docId, (int)$pid);
            } catch (\Throwable $e) {
                $this->log('nc-file-kept', ['doc_id' => (int)$docId, 'reason' => $e->getMessage()]);
            }
            return;
        }
        $this->query('update redcap_edocs_metadata set delete_date = ? where doc_id = ? and project_id = ? and delete_date is null', [NOW, (int)$docId, (int)$pid]);
    }

    /**
     * Deletes the record's previous network file, as REDCap's File Version
     * History does: it shows as a deleted version of nc_network.
     */
    private function discardNetworkVersion($pid, $record, $event, $docId)
    {
        if (!ctype_digit((string)$docId)) return;
        if ($this->redcapHas('deleteFileVersion')) {
            try {
                $this->framework->deleteFileVersion((string)$record, self::HOST_FIELDS['network'], (int)$docId, $event ?: null, 1);
            } catch (\Throwable $e) {
                $this->log('nc-file-kept', ['record' => (string)$record, 'doc_id' => (int)$docId, 'reason' => $e->getMessage()]);
            }
            return;
        }
        $this->query('update redcap_edocs_metadata set delete_date = ? where doc_id = ? and project_id = ? and delete_date is null', [NOW, (int)$docId, (int)$pid]);
    }

    /**
     * @return array{0: array, 1: string[], 2: array<string,int>} rows, problems, highest instance per repeating form
     */
    private function validateRows($Proj, $record, $host, $rows, $event)
    {
        $pk = $Proj->table_pk;
        $problems = [];
        $instances = [];
        $designForm = fn($form) => is_string($form) && str_starts_with($form, 'nc_') && isset($Proj->forms[$form]);
        foreach ($rows as $i => &$row) {
            if (!is_array($row)) { $problems[] = "row $i is not an object"; continue; }
            if ((string)($row[$pk] ?? '') !== (string)$record) { $problems[] = "row $i names another record"; continue; }
            $repeatForm = $row['redcap_repeat_instrument'] ?? null;
            if ($repeatForm !== null) {
                if (!$designForm($repeatForm) || !$Proj->isRepeatingForm($event, $repeatForm)) { $problems[] = "row $i: $repeatForm is not a repeating nc_ instrument"; continue; }
                $n = (int)($row['redcap_repeat_instance'] ?? 0);
                if ($n < 1) { $problems[] = "row $i: bad instance"; continue; }
                $instances[$repeatForm] = max($instances[$repeatForm] ?? 0, $n);
            }
            foreach ($row as $field => $value) {
                if ($field === $pk || $field === 'redcap_repeat_instrument' || $field === 'redcap_repeat_instance') continue;
                // The event is the trusted context's; save() sets it.
                if ($field === 'redcap_event_name') continue;
                if (!is_string($value)) { $problems[] = "$field: value is not a string"; continue; }
                if (preg_match('/^(.+)_complete$/', $field, $m) && $designForm($m[1])) continue;
                $base = $field;
                $code = null;
                if (preg_match('/^(.+)___(.+)$/', $field, $m)) { $base = $m[1]; $code = $m[2]; }
                $meta = $Proj->metadata[$base] ?? null;
                if (!$meta) { $problems[] = "$field is not in the data dictionary"; continue; }
                if (!$designForm($meta['form_name'])) { $problems[] = "$field belongs to {$meta['form_name']}, which the interview does not write"; continue; }
                if ($Proj->longitudinal && !in_array($meta['form_name'], $Proj->eventsForms[$event] ?? [], true)) { $problems[] = "{$meta['form_name']} is not designated in this event"; continue; }
                if ($repeatForm !== null && $meta['form_name'] !== $repeatForm) { $problems[] = "$field is not on $repeatForm"; continue; }
                if ($code !== null) {
                    if ($meta['element_type'] !== 'checkbox' || !array_key_exists($code, parseEnum($meta['element_enum']))) $problems[] = "$field: no such checkbox option";
                }
            }
        }
        unset($row);
        // Forms the design no longer writes any instance of still get their
        // instances removed.
        foreach (array_keys($Proj->forms) as $form) {
            if ($designForm($form) && $Proj->isRepeatingForm($event, $form) && !isset($instances[$form])) $instances[$form] = 0;
        }
        return [$rows, $problems, $instances];
    }

    private function deleteExtraInstances($Proj, $record, $instances, $event)
    {
        $pid = $Proj->project_id;
        $table = \REDCap::getDataTable($pid);
        $deleted = [];
        foreach ($instances as $form => $keep) {
            $fields = array_keys($Proj->forms[$form]['fields']);
            $q = $this->query(
                "select distinct coalesce(instance, 1) as i from $table where project_id = ? and event_id = ? and record = ? and field_name in (" .
                implode(',', array_fill(0, count($fields), '?')) . ')',
                array_merge([$pid, $event, $record], $fields)
            );
            while ($r = $q->fetch_assoc()) {
                $i = (int)$r['i'];
                if ($i > $keep) {
                    // Documented developer method (REDCap 11.3+): deletes one instance of a repeating instrument.
                    $uniqueEvent = $Proj->longitudinal ? $Proj->getUniqueEventNames($event) : null;
                    if (!\REDCap::deleteRecord($pid, $record, null, $uniqueEvent, $form, $i)) {
                        throw new \Exception("Could not delete $form instance $i of record $record");
                    }
                    $deleted[] = "$form#$i";
                }
            }
        }
        return $deleted;
    }

    private function save($pid, $rows, $event = null)
    {
        // Longitudinal: every row names its event (REDCap requires it).
        $Proj = new \Project($pid);
        if ($Proj->longitudinal) {
            $name = $Proj->getUniqueEventNames($event ?: $Proj->firstEventId);
            foreach ($rows as &$row) $row = ['redcap_event_name' => $name] + $row;
            unset($row);
        }
        return \REDCap::saveData([
            'project_id' => $pid,
            'dataFormat' => 'json',
            'data' => json_encode($rows),
            'overwriteBehavior' => 'overwrite',
            'skipFileUploadFields' => false,
        ]);
    }

    /**
     * Values that a field's REDCap validation would refuse. One mismatch
     * between what a stage records and the data dictionary (a stage that
     * records a date at another resolution than the field expects, or a
     * dictionary generated by an earlier version) must never fail the whole
     * interview, because REDCap::saveData refuses every row when one value
     * fails. A date in a year field is stored as its year; any other value
     * is left blank. The network file (nc_network) keeps every value as it
     * was recorded, and each change is written to the project's Logging page.
     *
     * @return array{0: array, 1: string[]} rows, notes
     */
    private function fitValidation($Proj, $rows)
    {
        $notes = [];
        foreach ($rows as &$row) {
            $where = isset($row['redcap_repeat_instrument']) ? "{$row['redcap_repeat_instrument']} #{$row['redcap_repeat_instance']}" : 'record';
            foreach ($row as $field => $value) {
                $meta = $Proj->metadata[$field] ?? null;
                if (!$meta || $meta['element_type'] !== 'text' || !is_string($value) || $value === '') continue;
                // REDCap stores some types under legacy names (int, float);
                // saveData checks dates in their Y-M-D form.
                $type = \convertDateValidtionToYMD(\convertLegacyValidationType((string)$meta['element_validation_type']));
                if ($type === '') continue;
                $regex = \getValTypes($type)['regex_php'] ?? null;
                if (!$regex || preg_match($regex, $value)) continue;
                $fixed = '';
                if ($type === 'integer' && preg_match('/^(\d{1,4})-\d{2}(-\d{2})?$/', $value, $m)) $fixed = (string)(int)$m[1];
                $row[$field] = $fixed;
                $notes[] = $fixed === ''
                    ? "$field ($where): the value \"$value\" does not match the field's validation ($type), so the field was left blank. The network file contains the value."
                    : "$field ($where): the date \"$value\" was stored as the year $fixed, because the field's validation is $type. The network file contains the full date.";
            }
        }
        unset($row);
        return [$rows, $notes];
    }

    /**
     * Calculates the summary fields again from the record's data. Each field
     * says how in its annotation (written by the storage design):
     *   @NC-SUMMARY="count <instrument>"   instances of a repeating instrument
     *   @NC-SUMMARY="density <edge instrument> <node instrument> <from> <from type> <to> <to type>"
     *     distinct pairs of different nodes of the node instrument joined by
     *     an edge, divided by n(n-1)/2; blank with fewer than two nodes. An
     *     edge counts when both of its ends name an existing instance of the
     *     node instrument, as in the export page.
     * Only changed values are written.
     */
    private function updateSummary($pid, $record, $event = null)
    {
        $Proj = new \Project($pid);
        $specs = [];
        foreach ($Proj->metadata as $field => $m) {
            if (preg_match('/@NC-SUMMARY="([^"]*)"/', (string)($m['misc'] ?? ''), $mm)) $specs[$field] = preg_split('/\s+/', trim($mm[1]));
        }
        if (!$specs) return [];
        $event = $event ?: $Proj->firstEventId;
        $table = \REDCap::getDataTable($pid);
        $rowsOf = function ($fields) use ($pid, $event, $record, $table) {
            $out = [];
            if (!$fields) return $out;
            $q = $this->query(
                "select coalesce(instance, 1) as i, field_name, value from $table where project_id = ? and event_id = ? and record = ? and field_name in (" .
                implode(',', array_fill(0, count($fields), '?')) . ')',
                array_merge([$pid, $event, $record], $fields)
            );
            while ($r = $q->fetch_assoc()) $out[(int)$r['i']][$r['field_name']] = (string)$r['value'];
            return $out;
        };
        $instances = function ($form) use ($Proj, $rowsOf) {
            if (!isset($Proj->forms[$form])) return null;
            return array_keys($rowsOf(array_keys($Proj->forms[$form]['fields'])));
        };
        $want = [];
        foreach ($specs as $field => $s) {
            if ($s[0] === 'count' && count($s) === 2) {
                $n = $instances($s[1]);
                if ($n !== null) $want[$field] = (string)count($n);
            } elseif ($s[0] === 'density' && count($s) === 7) {
                [, $edgeForm, $nodeForm, $from, $fromType, $to, $toType] = $s;
                $nodes = $instances($nodeForm);
                if ($nodes === null || !isset($Proj->forms[$edgeForm])) continue;
                $n = count($nodes);
                if ($n < 2) { $want[$field] = ''; continue; }
                $exists = array_flip($nodes);
                $pairs = [];
                foreach ($rowsOf([$from, $fromType, $to, $toType]) as $edge) {
                    if (($edge[$fromType] ?? '') !== $nodeForm || ($edge[$toType] ?? '') !== $nodeForm) continue;
                    $a = (int)($edge[$from] ?? 0);
                    $b = (int)($edge[$to] ?? 0);
                    if ($a === $b || !isset($exists[$a]) || !isset($exists[$b])) continue;
                    $pairs[min($a, $b) . '|' . max($a, $b)] = true;
                }
                $want[$field] = sprintf('%.4f', count($pairs) / ($n * ($n - 1) / 2));
            }
        }
        $now = [];
        foreach ($rowsOf(array_keys($want))[1] ?? [] as $f => $v) $now[$f] = $v;
        $changed = array_filter($want, fn($v, $f) => ($now[$f] ?? '') !== $v, ARRAY_FILTER_USE_BOTH);
        if (!$changed) return [];
        $res = $this->save($pid, [[$Proj->table_pk => (string)$record] + $changed], $event);
        if (!empty($res['errors'])) $this->log('Network Canvas summary not updated', ['record' => $record, 'errors' => json_encode($res['errors'])]);
        return $changed;
    }

    /* ----------------------------------------------------------- helpers */

    private function hostValues($values)
    {
        $out = [];
        foreach ($values as $k => $v) $out[self::HOST_FIELDS[$k]] = (string)$v;
        return $out;
    }

    /** The record's current values of the module's host fields (blank omitted). */
    private function getHostValues($pid, $record, $event = null)
    {
        $fields = array_values(self::HOST_FIELDS);
        // Longitudinal: the values of one event (wave) only.
        $data = \REDCap::getData(['project_id' => $pid, 'records' => [(string)$record], 'fields' => $fields, 'return_format' => 'array']
            + ($event ? ['events' => [(int)$event]] : []));
        $out = [];
        foreach ($data[$record] ?? [] as $event => $values) {
            if (!is_array($values)) continue;
            foreach ($fields as $f) {
                if (array_key_exists($f, $values) && $values[$f] !== '' && !isset($out[$f])) $out[$f] = (string)$values[$f];
            }
        }
        return $out;
    }

    /**
     * Make REDCap show the interview as started (a partial survey response),
     * as it would after a participant submitted the first page of a
     * multi-page survey: first_submit_time is set and completion_time stays
     * empty. REDCap's Participant List, Record Status Dashboard, record home
     * page, reports and exports then show a partial response.
     *
     * REDCap asks for a return code (Save & Return Later on) or offers only
     * "Start over" (Save & Return Later off) when a participant link opens a
     * partial response. "Allow respondents to return without needing a
     * return code" lets the invitation, ASI and survey queue links open it
     * directly; so does the module's answer to the proposed hook
     * redcap_module_survey_requires_return_code where REDCap has it, with or
     * without Save & Return Later. So the response is changed only when
     * REDCap has the hook, or the interview survey allows returning without
     * a code. Otherwise it is left as it is.
     *
     * The External Module framework's markSurveyResponseStarted() does this
     * where the framework has it. Otherwise the module updates
     * redcap_surveys_response (an internal table) for this record's own
     * response only.
     */
    private function markResponseStarted($pid, $record, $form, $eventId, $instance, $responseId)
    {
        $survey = $this->surveySettings($pid, $form);
        if (!$survey) return 'no-survey';
        $returnWithoutCode = (int)$survey['save_and_return'] === 1 && (int)$survey['save_and_return_code_bypass'] === 1;
        if (!$returnWithoutCode && !$this->redcapHas('redcap_module_survey_requires_return_code')) return 'unchanged: survey settings';
        $instance = (int)($instance ?: 1);
        if (!$eventId) $eventId = (new \Project($pid))->firstEventId;
        if ($this->redcapHas('markSurveyResponseStarted')) {
            // The External Module framework's method (proposed): REDCap's own
            // update, logged by REDCap, for this record's participant response.
            try {
                $res = $this->framework->markSurveyResponseStarted($pid, (string)$record, $form, $eventId, $instance);
            } catch (\Throwable $e) {
                return 'unchanged: ' . $e->getMessage();
            }
            if ($res['status'] === 'completed') return 'complete';
            if ($res['status'] === 'already-started') return 'partial';
            \REDCap::logEvent('Network Canvas interview started', 'Survey response marked as partially completed', null, (string)$record, (int)$eventId, (int)$pid);
            return 'marked partial';
        }
        $q = $this->query(
            'select r.response_id, r.first_submit_time, r.completion_time from redcap_surveys_response r
             join redcap_surveys_participants p on p.participant_id = r.participant_id
             where p.survey_id = ? and p.event_id = ? and r.record = ? and r.instance = ?
             order by (r.response_id = ?) desc, r.completion_time is not null desc, r.response_id desc limit 1',
            [(int)$survey['survey_id'], (int)$eventId, (string)$record, $instance, (int)$responseId]
        );
        $row = $q->fetch_assoc();
        if (!$row) return 'no-response';
        if ($row['completion_time'] !== null) return 'complete';
        if ($row['first_submit_time'] !== null) return 'partial';
        $this->query(
            'update redcap_surveys_response set first_submit_time = ?, start_time = ifnull(start_time, ?)
             where response_id = ? and first_submit_time is null and completion_time is null',
            [NOW, NOW, (int)$row['response_id']]
        );
        // A project log entry (REDCap::logEvent, a documented method). It also
        // moves the project's last activity time, which makes REDCap's page
        // cache (Rapid Retrieval) drop pages that still show no response.
        \REDCap::logEvent('Network Canvas interview started', 'Survey response marked as partially completed', null, (string)$record, (int)$eventId, (int)$pid);
        return 'marked partial';
    }

    /**
     * Whether REDCap has an email address for this record's participant: an
     * invitation address in the Participant List, or the project's
     * designated email field.
     */
    private function participantEmailKnown($pid, $record)
    {
        $q = $this->query(
            "select 1 from redcap_surveys_participants p join redcap_surveys_response r on r.participant_id = p.participant_id
             join redcap_surveys s on s.survey_id = p.survey_id
             where s.project_id = ? and r.record = ? and p.participant_email is not null and p.participant_email <> '' limit 1",
            [$pid, (string)$record]
        );
        if ($q->fetch_assoc()) return true;
        $field = (string)((new \Project($pid))->project['survey_email_participant_field'] ?? '');
        if ($field === '') return false;
        $data = \REDCap::getData(['project_id' => $pid, 'records' => [(string)$record], 'fields' => [$field], 'return_format' => 'array']);
        foreach ($data[$record] ?? [] as $values) {
            if (is_array($values) && trim((string)($values[$field] ?? '')) !== '') return true;
        }
        return false;
    }

    private function surveySettings($pid, $form)
    {
        return $this->query('select survey_id, save_and_return, save_and_return_code_bypass from redcap_surveys where project_id = ? and form_name = ?', [$pid, $form])->fetch_assoc();
    }

    /** The @codaco/interview version baked into app/ at build time. */
    private function runtimeVersion()
    {
        static $v = null;
        if ($v === null) {
            $info = json_decode(@file_get_contents(__DIR__ . '/app/build-info.json') ?: '{}', true);
            $v = (string)($info['interviewVersion'] ?? 'unknown');
        }
        return $v;
    }

    private function storeJson($pid, $json, $name)
    {
        $tmp = $this->createTempFile();
        file_put_contents($tmp, $json);
        return \REDCap::storeFile($tmp, $pid, $name);
    }

    private function checkUserCanEdit($pid, $user_id, $record, $form)
    {
        if (!$user_id) return 'Not signed in.';
        $rights = \REDCap::getUserRights($user_id)[$user_id] ?? null;
        if (!$rights) return 'No rights in this project.';
        // REDCap 15+ encodes form rights as a bitmask (128 marker | 1 read-only |
        // 2 view-edit | 8 edit survey responses | 16 delete); older values are
        // 0/1/2/3. UserRights knows both.
        $formRight = $rights['forms'][$form] ?? '0';
        if (!\UserRights::hasDataViewingRights($formRight, 'view-edit')) return 'No edit rights on the interview instrument.';
        if (!empty($rights['group_id'])) {
            $recordGroup = \Records::getRecordGroupId($pid, $record);
            if ((string)$recordGroup !== (string)$rights['group_id']) return 'Record is outside your data access group.';
        }
        return null;
    }

    private function localTime($iso)
    {
        if (!$iso) return '';
        $ts = strtotime($iso);
        return $ts ? date('Y-m-d H:i:s', $ts) : '';
    }

    private function ms($t0)
    {
        return (int)round((microtime(true) - $t0) * 1000);
    }
}
