<?php
namespace NetworkCanvas\NetworkCanvasModule;

/**
 * Prototype: Network Canvas Architect inside REDCap (pages/architect.php).
 *
 * Storage (module project settings unless noted):
 *   architect-protocol      working copy, protocol JSON (when there is none
 *                           and protocol-file is set, architect-load returns
 *                           that file as startFrom and Architect starts from it)
 *   architect-revision      increases by one on every save; a save must name
 *                           the revision it was based on (out-of-date windows
 *                           are refused)
 *   architect-resources     the working copy's resources, {assetId: sha256};
 *                           the files themselves are stored once each (see
 *                           ResourceTrait.php)
 *   architect-rows          the module's data dictionary rows generated from
 *                           the working copy (host fields + nc_ instruments)
 *   architect-repeating     instruments that must be repeating
 *   architect-applied-hash  hash of the rows last written to REDCap's fields
 *                           (development) or draft (production)
 *   architect-sync          what happened to REDCap's fields last time
 *   architect-published     the version interviews use (versionDoc, see
 *                           protocol-current in ResourceTrait.php)
 *   architect-names         REDCap name parts, choice codes and field names (see
 *                           StableNames in storageDesign.ts); entries are
 *                           only ever added, never replaced or removed
 *   architect-labels        instrument names shown in REDCap, by instrument
 *   architect-refusal       {revision, reason}: why the saved revision cannot
 *                           be handed to a host (Architect's download check)
 *   architect-rights-forms  nc_ instruments whose user rights were set
 *   module log              nc-architect-published, one entry per version
 *
 * Publishing writes a version document on the server from the saved working
 * copy (protocol.json, the REDCap name parts and which stored file each
 * resource is), so a version never depends on the browser window staying
 * open and never copies a resource. In development every save is published
 * at once.
 */
trait ArchitectTrait
{
    private static $ARCH_COLS = ['field_name', 'form_name', 'section_header', 'field_type', 'field_label', 'select_choices_or_calculations', 'field_note', 'text_validation_type_or_show_slider_number', 'text_validation_min', 'text_validation_max', 'identifier', 'branching_logic', 'required_field', 'custom_alignment', 'question_number', 'matrix_group_name', 'matrix_ranking', 'field_annotation'];
    private static $ARCH_DEFAULT_HOST = 'network_canvas';

    public function architectAjax($action, $payload, $pid, $user_id)
    {
        if (!$user_id || !$this->getUser()->hasDesignRights($pid)) return ['error' => 'Project Design rights are required.'];
        $t0 = microtime(true);
        try {
            switch ($action) {
                case 'architect-load':
                    return $this->archLoad($pid, $t0);
                case 'architect-save':
                    return $this->archLocked($pid, fn() => $this->archSave($pid, $user_id, $payload, $t0));
                case 'architect-status':
                    return $this->archLocked($pid, function () use ($pid, $user_id, $t0) {
                        $status = $this->archStatus($pid, true);
                        // Development: interviews always use the saved protocol.
                        // A save whose publication failed is published here.
                        if ($this->archShouldAutoPublish($pid, $status)) $status = $this->archPublishNow($pid, $user_id, true)['status'] ?? $status;
                        return ['status' => $status, 'ms' => $this->archMs($t0)];
                    });
                case 'architect-apply':
                    return $this->archLocked($pid, fn() => ['sync' => $this->archSync($pid), 'status' => $this->archStatus($pid, false), 'ms' => $this->archMs($t0)]);
                case 'architect-publish':
                    return $this->archLocked($pid, fn() => $this->archPublish($pid, $user_id, $payload, $t0));
                case 'architect-have':
                    // Which resource files REDCap does not have yet (Architect uploads only those).
                    return ['missing' => $this->resMissing($pid, (array)($payload['hashes'] ?? []))];
                case 'architect-compare':
                    return $this->archCompareContext($pid);
                case 'architect-fields':
                    return ['fields' => $this->archProjectFields($pid)];
                case 'architect-names':
                    // Choice codes for names saved before codes were: stored
                    // without a new revision, because REDCap's fields keep
                    // the codes that they have (opening Architect changes nothing).
                    return $this->archLocked($pid, function () use ($pid, $payload) {
                        if ((int)($payload['revision'] ?? -1) !== (int)$this->archGet($pid, 'architect-revision')) return ['skipped' => true];
                        $sent = json_decode((string)($payload['names'] ?? '{}'), true) ?: [];
                        $this->archMergeNames($pid, ['scopes' => $sent['scopes'] ?? [], 'codes' => $sent['codes'] ?? [], 'fields' => $sent['fields'] ?? []]);
                        return ['ok' => true];
                    });
            }
        } catch (\Throwable $e) {
            return ['error' => get_class($e) . ': ' . $e->getMessage()];
        }
        return ['error' => 'Unknown action'];
    }

    /* --------------------------------------------------------- settings */

    private function archGet($pid, $key)
    {
        return $this->getProjectSetting($key, $pid);
    }

    private function archSet($pid, $key, $value)
    {
        $this->setProjectSetting($key, $value, $pid);
    }

    private function archJson($pid, $key)
    {
        $v = $this->archGet($pid, $key);
        return is_string($v) && $v !== '' ? json_decode($v, true) : null;
    }

    private function archHost($pid)
    {
        return $this->archGet($pid, 'interview-instrument') ?: self::$ARCH_DEFAULT_HOST;
    }

    /**
     * Whether REDCap creates the record as soon as a participant opens the
     * survey on $form: REDCap knows the @CREATE-RECORD-ON-OPEN action tag
     * (a proposed core change) and a field of the instrument carries it.
     */
    private function createsRecordOnOpen($Proj, $form)
    {
        if (!isset(\Form::getActionTags()['@CREATE-RECORD-ON-OPEN'])) return false;
        foreach (array_keys($Proj->forms[$form]['fields'] ?? []) as $field) {
            if (\Form::hasActionTag('@CREATE-RECORD-ON-OPEN', $Proj->metadata[$field]['misc'] ?? null)) return true;
        }
        return false;
    }

    private function archMs($t0)
    {
        return (int)round((microtime(true) - $t0) * 1000);
    }

    private function archLocked($pid, $fn)
    {
        $name = "nc-architect-$pid";
        $got = $this->query('select get_lock(?, 20) as l', [$name])->fetch_assoc()['l'] ?? 0;
        if ((int)$got !== 1) return ['error' => 'Another save is in progress. Please try again.'];
        try {
            return $fn();
        } finally {
            $this->query('select release_lock(?)', [$name]);
        }
    }

    /* ------------------------------------------------------------ load */

    private function archLoad($pid, $t0)
    {
        // A project stored the earlier way (one archive of every resource,
        // one .netcanvas per version) is brought into the new layout first.
        $this->resMigrate($pid);
        $protocol = $this->archGet($pid, 'architect-protocol');
        $hasWorkingCopy = is_string($protocol) && $protocol !== '';
        // No working copy yet, but the project already has an interview
        // protocol (uploaded in the module settings or through the API):
        // Architect starts from that file instead of a blank protocol.
        $start = null;
        if (!$hasWorkingCopy) {
            $p = $this->resPayload($pid, $t0, 'all');
            if (empty($p['error'])) $start = ['name' => $p['name'], 'protocol' => $p['protocol'], 'names' => $p['names'], 'resources' => $p['assets']];
        }
        return [
            'revision' => (int)($this->archGet($pid, 'architect-revision') ?? 0),
            // API keys decrypted: Architect is for Project Design rights only.
            'protocol' => $hasWorkingCopy ? $this->secOpenProtocol($pid, $protocol, 'all') : null,
            'startFrom' => $start,
            // The working copy's resources: each with its sha256 and a signed
            // address, so Architect downloads only files it does not hold.
            'resources' => $this->resManifest($pid, $this->archJson($pid, 'architect-resources') ?: []),
            'upload' => [
                'url' => $this->getUrl('pages/resource-upload.php'),
                // Each piece of an upload stays well under PHP's limits.
                'chunkBytes' => (int)min(8 * 1048576, 0.5 * min($this->archIniBytes('post_max_size') ?: PHP_INT_MAX, $this->archIniBytes('upload_max_filesize') ?: PHP_INT_MAX)),
                'csrf' => $this->getCSRFToken(),
            ],
            'netcanvasUrl' => $this->getUrl('pages/resource.php') . '&netcanvas=1',
            'hostInstrument' => $this->archHost($pid),
            'names' => $this->archJson($pid, 'architect-names'),
            'status' => $this->archLocked($pid, function () use ($pid) {
                try {
                    $this->archGrantRights($pid);
                } catch (\Throwable $e) {
                    // Without the User Rights privilege (framework
                    // copyFormRights()): a user who has it does this when
                    // they next open a project page.
                }
                $status = $this->archStatus($pid, true);
                if ($this->archShouldAutoPublish($pid, $status)) $status = $this->archPublishNow($pid, $this->getUser()->getUsername(), true)['status'] ?? $status;
                return $status;
            }),
            // The project's fields that are not the module's own: a new
            // REDCap name must not clash with one of them.
            'projectFields' => $this->archProjectFields($pid),
            // The largest request PHP accepts (a save carries the protocol JSON).
            'maxRequestBytes' => $this->archIniBytes('post_max_size'),
            'ms' => $this->archMs($t0),
        ];
    }

    private function archIniBytes($key)
    {
        $v = trim((string)ini_get($key));
        if ($v === '' || $v === '0' || $v === '-1') return null;
        $n = (float)$v;
        switch (strtolower(substr($v, -1))) {
            case 'g': $n *= 1024;
            case 'm': $n *= 1024;
            case 'k': $n *= 1024;
        }
        return (int)$n;
    }

    /* ------------------------------------------------------------ save */

    private function archIsModuleRow($row, $host)
    {
        $form = (string)($row['form_name'] ?? '');
        $field = (string)($row['field_name'] ?? '');
        return str_starts_with($form, 'nc_') || ($form === $host && str_starts_with($field, 'nc_'));
    }

    private function archSave($pid, $user_id, $payload, $t0)
    {
        $base = (int)($payload['revision'] ?? -1);
        $cur = (int)($this->archGet($pid, 'architect-revision') ?? 0);
        if ($base !== $cur) return ['conflict' => true, 'revision' => $cur, 'saved' => $this->archJson($pid, 'architect-saved')];

        $protocolJson = (string)($payload['protocol'] ?? '');
        $protocol = json_decode($protocolJson, true);
        if (!is_array($protocol) || !isset($protocol['codebook'], $protocol['stages'])) return ['error' => 'Bad protocol.'];
        $rows = json_decode((string)($payload['rows'] ?? ''), true);
        $repeating = json_decode((string)($payload['repeating'] ?? '[]'), true);
        if (!is_array($rows) || !is_array($repeating)) return ['error' => 'Bad dictionary rows.'];
        $host = $this->archHost($pid);
        // The module only ever writes its own rows.
        foreach ($rows as $r) {
            if (!is_array($r) || !$this->archIsModuleRow($r, $host)) return ['error' => 'A generated row is not one of the module\'s own fields.'];
        }

        $rev = $cur + 1;
        // API keys are stored encrypted; an unchanged key keeps its ciphertext.
        $protocolJson = $this->secSealProtocol($pid, $protocolJson, $this->archGet($pid, 'architect-protocol'));
        $this->archSet($pid, 'architect-protocol', $protocolJson);
        $this->archSet($pid, 'architect-revision', $rev);
        $this->archSet($pid, 'architect-saved', json_encode(['at' => date('Y-m-d H:i:s'), 'by' => $user_id, 'revision' => $rev, 'bytes' => strlen($protocolJson)]));
        // The resources: {assetId: sha256}. Architect has uploaded every file
        // that REDCap did not have (pages/resource-upload.php) before saving.
        if (isset($payload['resources'])) {
            $map = json_decode((string)$payload['resources'], true);
            if (!is_array($map)) return ['error' => 'Bad resources.'];
            $this->resSaveWorkingCopy($pid, $map);
        }
        $this->archMergeNames($pid, json_decode((string)($payload['names'] ?? '{}'), true) ?: []);
        $labels = json_decode((string)($payload['labels'] ?? '{}'), true);
        if (is_array($labels)) {
            $labels = array_filter($labels, fn($l, $form) => str_starts_with((string)$form, 'nc_') && is_string($l) && $l !== '', ARRAY_FILTER_USE_BOTH);
            $this->archSet($pid, 'architect-labels', json_encode(array_map(fn($l) => mb_substr(strip_tags($l), 0, 200), $labels), JSON_FORCE_OBJECT));
        }
        // Architect's own check of whether the protocol may be handed out (a
        // missing finish text, labels that read the same, …), for this revision.
        $this->archSet($pid, 'architect-refusal', json_encode(['revision' => $rev, 'reason' => trim(mb_substr((string)($payload['refusal'] ?? ''), 0, 500))]));
        $rowsJson = json_encode(array_values($rows));
        $this->archSet($pid, 'architect-rows', $rowsJson);
        $this->archSet($pid, 'architect-repeating', json_encode(array_values($repeating)));
        $saveMs = $this->archMs($t0);

        $sync = null;
        if (sha1($rowsJson) !== $this->archGet($pid, 'architect-applied-hash')) $sync = $this->archSync($pid);
        $status = $this->archStatus($pid, false);
        // Development: publish this revision now, on the server, so that an
        // interview never uses an older version than the saved protocol, even
        // if the window closes straight after the change.
        $publishMs = null;
        if ($this->archShouldAutoPublish($pid, $status)) {
            $tp = microtime(true);
            $status = $this->archPublishNow($pid, $user_id, true)['status'] ?? $status;
            $publishMs = $this->archMs($tp);
        }
        return [
            'ok' => true,
            'revision' => $rev,
            'sync' => $sync,
            'status' => $status,
            'saveMs' => $saveMs,
            'publishMs' => $publishMs,
            'ms' => $this->archMs($t0),
        ];
    }

    /* ---------------------------------------------------- REDCap's fields */

    /** The module's rows in REDCap's live dictionary, or in the draft, keyed by field name. */
    private function archModuleRows($pid, $draft, $host)
    {
        $out = [];
        foreach (\REDCap::getDataDictionary($pid, 'array', false, null, null, $draft) as $name => $row) {
            if ($this->archIsModuleRow($row, $host)) $out[$row['field_name']] = $row;
        }
        return $out;
    }

    private function archMerge($current, $generated, $host)
    {
        $hostRows = array_values(array_filter($generated, fn($r) => $r['form_name'] === $host));
        $designRows = array_values(array_filter($generated, fn($r) => $r['form_name'] !== $host));
        $kept = [];
        $insertAt = -1;
        foreach ($current as $row) {
            if (!$this->archIsModuleRow($row, $host)) $kept[] = $row;
            if ($row['form_name'] === $host) $insertAt = count($kept);
        }
        if ($insertAt === -1) return array_merge($kept, $hostRows, $designRows);
        return array_merge(array_slice($kept, 0, $insertAt), $hostRows, $designRows, array_slice($kept, $insertAt));
    }

    private function archCsv($rows)
    {
        $path = $this->createTempFile();
        $fh = fopen($path, 'w');
        fputcsv($fh, self::$ARCH_COLS, ',', '"', '');
        foreach ($rows as $r) fputcsv($fh, array_map(fn($c) => (string)($r[$c] ?? ''), self::$ARCH_COLS), ',', '"', '');
        fclose($fh);
        return $path;
    }

    private function archNorm($v)
    {
        return preg_replace('/\s+/', ' ', trim((string)$v));
    }

    /** Field names added, changed (any column) and removed between two keyed row sets. */
    private function archDiff($before, $after)
    {
        $added = array_values(array_diff(array_keys($after), array_keys($before)));
        $removed = array_values(array_diff(array_keys($before), array_keys($after)));
        $changed = [];
        foreach ($after as $name => $row) {
            if (!isset($before[$name])) continue;
            $cols = [];
            foreach (self::$ARCH_COLS as $c) {
                if ($this->archNorm($before[$name][$c] ?? '') !== $this->archNorm($row[$c] ?? '')) $cols[] = $c;
            }
            if ($cols) $changed[] = ['field' => $name, 'columns' => $cols];
        }
        return ['added' => $added, 'changed' => $changed, 'removed' => $removed];
    }

    private function archKeyed($rows)
    {
        $out = [];
        foreach ($rows as $r) $out[$r['field_name']] = $r;
        return $out;
    }

    /**
     * Brings REDCap's fields in line with the latest generated rows, as far as
     * the project's status allows:
     *   development          applied at once (documented importDataDictionary)
     *   production, draft on written into the draft (undocumented internals)
     *   production, no draft held until Draft Mode is on
     *   draft submitted      refused until the review is finished
     */
    private function archSync($pid)
    {
        $rowsJson = $this->archGet($pid, 'architect-rows');
        if (!$rowsJson) return null;
        $rows = json_decode($rowsJson, true);
        $hash = sha1($rowsJson);
        $host = $this->archHost($pid);
        $Proj = new \Project($pid, true);
        $status = (int)$Proj->project['status'];
        $draft = (int)$Proj->project['draft_mode'];
        $t = microtime(true);
        $info = ['at' => date('Y-m-d H:i:s'), 'projectStatus' => $status, 'draftMode' => $draft];
        // The instruments that exist before this change keep the user rights
        // that they have; new ones get the host instrument's (archGrantRights).
        $this->archRightsBaseline($pid);
        try {
            if ($status === 0) {
                $before = $this->archModuleRows($pid, false, $host);
                $current = array_values(\REDCap::getDataDictionary($pid, 'array', false, null, null, false));
                $this->importDataDictionary($pid, $this->archCsv($this->archMerge($current, $rows, $host)));
                $this->archApplyLabels($pid, 'redcap_metadata');
                $info['outcome'] = 'applied';
                $info['ms'] = (int)round((microtime(true) - $t) * 1000);
                $after = $this->archModuleRows($pid, false, $host);
            } elseif ($status === 1 && $draft === 1 && $this->archDraftWrites()) {
                $before = $this->archModuleRows($pid, true, $host);
                $current = array_values(\REDCap::getDataDictionary($pid, 'array', false, null, null, true));
                if (method_exists($this->framework, 'importDataDictionaryToDraft')) {
                    $this->framework->importDataDictionaryToDraft($pid, $this->archCsv($this->archMerge($current, $rows, $host)), ',', $this->archJson($pid, 'architect-labels') ?: []);
                } else {
                    $this->archWriteDraft($pid, $this->archMerge($current, $rows, $host));
                    $this->archApplyLabels($pid, 'redcap_metadata_temp');
                }
                $info['outcome'] = 'drafted';
                $info['ms'] = (int)round((microtime(true) - $t) * 1000);
                $after = $this->archModuleRows($pid, true, $host);
            } else {
                $before = $this->archModuleRows($pid, $status === 1 && $draft > 0, $host);
                $after = $this->archKeyed($rows);
                // The administrators do not let Architect write into drafts:
                // the researcher uploads the data dictionary that Architect
                // offers, on REDCap's Data Dictionary page.
                $info['outcome'] = ($status === 1 && $draft === 1) ? 'manual' : (($status === 1 && $draft === 0) ? 'held' : 'refused');
            }
            $info += $this->archDiff($before, $after);
            if ($info['outcome'] === 'applied' || $info['outcome'] === 'drafted') {
                $this->archSet($pid, 'architect-applied-hash', $hash);
                if (!$this->archGet($pid, 'interview-instrument')) $this->archSet($pid, 'interview-instrument', $host);
                \REDCap::logEvent('Network Canvas Architect: ' . ($info['outcome'] === 'applied' ? 'changed the fields' : 'wrote changes into the draft'), sprintf('%d added, %d changed, %d removed', count($info['added']), count($info['changed']), count($info['removed'])), null, null, null, $pid);
            }
        } catch (\Throwable $e) {
            $info['outcome'] = 'error';
            $info['error'] = $e->getMessage();
        }
        $info['repeatingSet'] = $this->archEnsureRepeating($pid);
        try {
            $info['rightsSet'] = $this->archGrantRights($pid);
        } catch (\Throwable $e) {
            // Without the User Rights privilege: a user who has it does this
            // when they next open a project page (archEveryPageTop).
            $info['rightsSet'] = [];
            $info['rightsRefused'] = $e->getMessage();
        }
        $this->archSet($pid, 'architect-sync', json_encode($info));
        $this->log('nc-architect-fields', ['outcome' => $info['outcome'], 'ms' => $info['ms'] ?? 0, 'added' => count($info['added'] ?? []), 'changed' => count($info['changed'] ?? []), 'removed' => count($info['removed'] ?? [])]);
        return $info;
    }

    /**
     * Writes a full dictionary into the open draft, as REDCap's own Data
     * Dictionary upload does in Draft Mode. Uses REDCap classes that are not
     * documented for modules (Design, MetaData).
     */
    private function archWriteDraft($pid, $merged)
    {
        global $Proj, $status;
        $Proj = new \Project($pid, true);
        $status = $Proj->project['status'];
        if ((int)$Proj->project['draft_mode'] !== 1) throw new \Exception('Draft Mode is not on.');
        $dd = \Design::excel_to_array($this->archCsv($merged), ',');
        [$errors, $warnings, $dd] = \MetaData::error_checking($dd);
        if ($errors) throw new \Exception('REDCap refused the dictionary: ' . strip_tags(implode(' ', (array)$errors)));
        $sqlErrors = \MetaData::save_metadata($dd, false, false, $pid);
        if ($sqlErrors) throw new \Exception('REDCap could not save the draft: ' . implode(' ', (array)$sqlErrors));
    }

    /**
     * Makes the listed instruments repeating once they exist in the live
     * dictionary. With the framework's setFormRepeating(), REDCap's rule for
     * production applies: only administrators may change the repeating
     * setup, unless the server lets everyone. When the current user may not,
     * the instruments wait (architect-repeating-refused) until an
     * administrator opens any page of the project (archEveryPageTop), such as
     * the page that REDCap shows after approving the draft.
     */
    private function archEnsureRepeating($pid)
    {
        $wanted = $this->archJson($pid, 'architect-repeating') ?: [];
        $Proj = new \Project($pid, true);
        $event = $Proj->firstEventId;
        $set = [];
        $refused = null;
        $framework = method_exists(\ExternalModules\Project::class, 'setFormRepeating') ? $this->getProject($pid) : null;
        foreach ($wanted as $r) {
            $form = $r['form_name'] ?? '';
            if (!isset($Proj->forms[$form]) || $Proj->isRepeatingForm($event, $form)) continue;
            $label = trim((string)($r['custom_form_label'] ?? ''));
            if ($framework) {
                try {
                    if ($framework->setFormRepeating($form, $event, $label === '' ? null : $label)) $set[] = $form;
                } catch (\Throwable $e) {
                    $refused = $e->getMessage();
                    break;
                }
                continue;
            }
            $this->query('insert into redcap_events_repeat (event_id, form_name, custom_repeat_form_label) values (?, ?, ?)', [$event, $form, $label === '' ? null : $label]);
            $set[] = $form;
        }
        if ($framework && $refused !== $this->archGet($pid, 'architect-repeating-refused')) $this->archSet($pid, 'architect-repeating-refused', $refused);
        if ($set) \REDCap::logEvent('Network Canvas Architect: made instruments repeating', implode(', ', $set), null, null, null, $pid);
        return $set;
    }

    /** Codes of a choices string ("1, A | 2, B" → ["1","2"]). */
    private function archCodes($choices)
    {
        $codes = [];
        foreach (explode('|', (string)$choices) as $part) {
            $part = trim($part);
            if ($part === '') continue;
            $codes[] = strtolower(trim(explode(',', $part, 2)[0]));
        }
        sort($codes);
        return implode(',', $codes);
    }

    /**
     * Whether REDCap's live fields can take what the latest protocol saves:
     * every generated field exists on the same instrument with the same type,
     * validation and choice codes. Labels may differ.
     */
    private function archFieldsMatch($live, $rows)
    {
        $problems = [];
        foreach ($rows as $r) {
            $l = $live[$r['field_name']] ?? null;
            if (!$l) { $problems[] = "{$r['field_name']} is not in the live dictionary"; continue; }
            if ($l['form_name'] !== $r['form_name']) $problems[] = "{$r['field_name']} is on another instrument";
            if ($l['field_type'] !== $r['field_type']) $problems[] = "{$r['field_name']} has another type";
            if ($this->archNorm($l['text_validation_type_or_show_slider_number']) !== $this->archNorm($r['text_validation_type_or_show_slider_number'])) $problems[] = "{$r['field_name']} has other validation";
            if (in_array($r['field_type'], ['radio', 'checkbox', 'dropdown'], true) && $this->archCodes($l['select_choices_or_calculations']) !== $this->archCodes($r['select_choices_or_calculations'])) $problems[] = "{$r['field_name']} has other choices";
        }
        return $problems;
    }

    /* ---------------------------------------------------------- status */

    private function archStatus($pid, $poll)
    {
        $Proj = new \Project($pid, true);
        $status = (int)$Proj->project['status'];
        $draft = (int)$Proj->project['draft_mode'];
        $rowsJson = $this->archGet($pid, 'architect-rows');
        $rows = $rowsJson ? json_decode($rowsJson, true) : [];
        $pending = $rowsJson && sha1($rowsJson) !== $this->archGet($pid, 'architect-applied-hash');
        if ($poll) {
            // REDCap versions without the proposed redcap_module_draft_mode_changed
            // hook do not tell modules when Draft Mode starts or a draft is
            // approved, so the page's regular status check looks. With the
            // hook, archDraftModeChanged runs this check when the change
            // happens (even with Architect closed), and the status check finds
            // nothing left to do.
            // Changes not yet in REDCap: act on the project's current state
            // (write into a draft that is now open; record "held" once a
            // reviewed draft has been approved or rejected).
            $last = $this->archJson($pid, 'architect-sync');
            $writes = $this->archDraftWrites();
            if ($pending && (($status === 1 && $draft === 1 && $writes) || !$last || (int)$last['projectStatus'] !== $status || (int)$last['draftMode'] !== $draft)) {
                $this->archSync($pid);
                $pending = sha1($rowsJson) !== $this->archGet($pid, 'architect-applied-hash');
            }
            // Architect may not write into drafts: the researcher uploads the
            // data dictionary into the draft. Once the draft (or, after
            // approval, the live dictionary) has exactly the module's rows,
            // the changes are no longer waiting.
            if ($pending && !$writes && $status === 1) {
                $host = $this->archHost($pid);
                $d = $this->archDiff($this->archModuleRows($pid, $draft > 0, $host), $this->archKeyed($rows));
                if (!$d['added'] && !$d['changed'] && !$d['removed']) {
                    $this->archSet($pid, 'architect-applied-hash', sha1($rowsJson));
                    $this->archSet($pid, 'architect-sync', json_encode(['at' => date('Y-m-d H:i:s'), 'outcome' => 'drafted', 'byResearcher' => true, 'projectStatus' => $status, 'draftMode' => $draft, 'added' => [], 'changed' => [], 'removed' => []]));
                    $pending = false;
                }
            }
            if ($status === 1 && $draft === 1) $this->archApplyLabels($pid, 'redcap_metadata_temp');
            try {
                $this->archGrantRights($pid);
            } catch (\Throwable $e) {
            }
            // A draft that was written but then cancelled, removed by an
            // administrator, or discarded by moving the project back to
            // development: the live fields still lack the changes, so they
            // are waiting again (in development they are applied at once).
            $last = $this->archJson($pid, 'architect-sync');
            if (!$pending && $rowsJson && $draft === 0 && ($last['outcome'] ?? '') === 'drafted' && $this->archFieldsMatch($this->archModuleRows($pid, false, $this->archHost($pid)), $rows)) {
                $this->archSet($pid, 'architect-applied-hash', '');
                $this->archSync($pid);
                $pending = true;
            }
            $this->archEnsureRepeating($pid);
            $Proj = new \Project($pid, true);
        }
        $host = $this->archHost($pid);
        $live = $this->archModuleRows($pid, false, $host);
        $problems = $rowsJson ? $this->archFieldsMatch($live, $rows) : ['Nothing saved yet'];
        $event = $Proj->firstEventId;
        $repeatingMissing = [];
        foreach ($this->archJson($pid, 'architect-repeating') ?: [] as $r) {
            if (!$Proj->isRepeatingForm($event, $r['form_name'])) $repeatingMissing[] = $r['form_name'];
        }
        $published = $this->archJson($pid, 'architect-published');
        $revision = (int)($this->archGet($pid, 'architect-revision') ?? 0);
        $blocked = null;
        if (!$rowsJson) $blocked = 'Nothing has been saved yet.';
        elseif ($status === 0 && $pending) $blocked = 'REDCap\'s fields have not been changed yet.';
        elseif ($problems) $blocked = $status === 0 ? 'REDCap\'s fields do not match the protocol.' : 'REDCap\'s live fields do not match the protocol yet. The changes take effect when the draft is approved.';
        elseif ($repeatingMissing) $blocked = 'Some instruments are not repeating yet: ' . implode(', ', $repeatingMissing) . ($this->archGet($pid, 'architect-repeating-refused') ? '. Only an administrator can make instruments repeating in production: they are made repeating when an administrator next opens any page of this project.' : '');
        $refusal = $this->archJson($pid, 'architect-refusal');
        if ($blocked === null && $refusal && (int)$refusal['revision'] === $revision && $refusal['reason'] !== '') $blocked = 'Architect cannot hand out the protocol: ' . $refusal['reason'] . '.';
        // A public survey link opens the project's first instrument before
        // REDCap has saved a record, so the interview cannot start there,
        // unless REDCap creates the record when the survey opens (the
        // @CREATE-RECORD-ON-OPEN action tag on one of the host's fields).
        $forms = array_keys($Proj->forms);
        return [
            'hostFirst' => ($forms[0] ?? null) === $host && !$this->createsRecordOnOpen($Proj, $host),
            'publishError' => $this->archJson($pid, 'architect-publish-error'),
            'firstInstrument' => $forms[0] ?? null,
            'draftWrites' => $this->archDraftWrites(),
            'projectStatus' => $status,
            'draftMode' => $draft,
            'revision' => $revision,
            'saved' => $this->archJson($pid, 'architect-saved'),
            'pending' => (bool)$pending,
            'sync' => $this->archJson($pid, 'architect-sync'),
            'fieldProblems' => array_slice($problems, 0, 10),
            'repeatingMissing' => $repeatingMissing,
            // Why the current user could not make them repeating (framework setFormRepeating()).
            'repeatingRefused' => $repeatingMissing ? $this->archGet($pid, 'architect-repeating-refused') : null,
            // The last Draft Mode change that REDCap reported through the
            // redcap_module_draft_mode_changed hook (null without the hook).
            'draftModeEvent' => $this->archJson($pid, 'architect-draft-event'),
            'hostInstrument' => $host,
            'published' => $published,
            'canPublish' => $blocked === null,
            'publishBlocked' => $blocked,
            'upToDate' => $published && (int)$published['revision'] === $revision,
        ];
    }

    /* ------------------------------------------------- Draft Mode hook */

    /**
     * Called by the proposed redcap_module_draft_mode_changed hook when
     * REDCap changes the project's Draft Mode ($action: enter, submit,
     * approve, auto_approve, reject, reset or cancel), and by the proposed
     * redcap_module_project_status_changed hook ($action:
     * status_<old>_to_<new>), whether or not
     * Architect is open. Runs the status check's work at once (write waiting
     * changes into a draft that is now open, make new nc_ instruments
     * repeating, give users rights to them, record "held" after a review)
     * and stores what happened in architect-draft-event, which the status
     * check returns. Without the hook (older REDCap), Architect's status
     * check does the same work the next time that it looks.
     */
    public function archDraftModeChanged($pid, $action)
    {
        try {
            $row = $this->query('select status, draft_mode from redcap_projects where project_id = ?', [$pid])->fetch_assoc();
            $event = ['action' => $action, 'at' => date('Y-m-d H:i:s'), 'projectStatus' => (int)$row['status'], 'draftMode' => (int)$row['draft_mode']];
            if ($this->archGet($pid, 'architect-rows')) {
                $repeating = function () use ($pid) {
                    $Proj = new \Project($pid, true);
                    $forms = [];
                    foreach ($Proj->getRepeatingFormsEvents() ?: [] as $eventForms) if (is_array($eventForms)) $forms = array_merge($forms, array_keys($eventForms));
                    return $forms;
                };
                $repeatingBefore = $repeating();
                $rightsBefore = $this->archJson($pid, 'architect-rights-forms') ?: [];
                $syncBefore = $this->archGet($pid, 'architect-sync');
                $result = $this->archLocked($pid, fn() => $this->archStatus($pid, true));
                if (isset($result['error'])) $event['error'] = $result['error'];
                $event['madeRepeating'] = array_values(array_diff($repeating(), $repeatingBefore));
                $event['gaveRights'] = array_values(array_diff($this->archJson($pid, 'architect-rights-forms') ?: [], $rightsBefore));
                $syncAfter = $this->archGet($pid, 'architect-sync');
                $event['sync'] = $syncAfter !== $syncBefore ? ($this->archJson($pid, 'architect-sync')['outcome'] ?? null) : null;
            }
            $this->archSet($pid, 'architect-draft-event', json_encode($event));
            $this->log('nc-draft-mode-changed', [
                'project_id' => $pid,
                'action' => $action,
                'project_status' => $event['projectStatus'],
                'draft_mode' => $event['draftMode'],
                'made_repeating' => implode(',', $event['madeRepeating'] ?? []),
                'gave_rights' => implode(',', $event['gaveRights'] ?? []),
                'sync' => (string)($event['sync'] ?? ''),
                'page' => defined('PAGE') ? (string)PAGE : '',
                'user' => (string)(defined('USERID') ? USERID : ''),
            ]);
        } catch (\Throwable $e) {
            // Never break REDCap's Draft Mode page; Architect's status check
            // does the same work when it next looks.
            try {
                $this->log('nc-draft-mode-changed', ['project_id' => $pid, 'action' => $action, 'error' => $e->getMessage()]);
            } catch (\Throwable $ignored) {
            }
        }
    }

    /* --------------------------------------------------------- publish */

    private function archPublish($pid, $user_id, $payload, $t0)
    {
        $revision = (int)($this->archGet($pid, 'architect-revision') ?? 0);
        if ((int)($payload['revision'] ?? -1) !== $revision) return ['error' => 'The latest changes have not been saved yet. Try again in a moment.'];
        $res = $this->archPublishNow($pid, $user_id, !empty($payload['auto']));
        $res['ms'] = $this->archMs($t0);
        return $res;
    }

    /** Development: every saved revision is published as soon as it can be. */
    /**
     * Adds name parts, scopes and choice codes that the stored names do not
     * have yet. REDCap name parts are fixed when a variable or type first
     * appears: an entry is never replaced, so renames change labels only.
     */
    private function archMergeNames($pid, array $sent)
    {
        $names = $this->archJson($pid, 'architect-names') ?: ['variables' => [], 'types' => []];
        foreach (['variables', 'types'] as $k) {
            foreach (($sent[$k] ?? []) as $id => $part) {
                if (!isset($names[$k][$id]) && is_string($part) && preg_match('/^[a-z][a-z0-9_]*$/', $part)) $names[$k][$id] = $part;
            }
        }
        // Where each name part was used, so that a deleted variable's name is
        // never given to a new one (Architect reads it; designs do not).
        foreach (($sent['scopes'] ?? []) as $id => $scope) {
            if (!isset($names['scopes'][$id]) && is_string($scope) && preg_match('/^(ego|node|edge)(:[^\s]{1,200})?$/', $scope)) $names['scopes'][$id] = $scope;
        }
        // Choice codes: by variable, then by option value (JSON). A code is
        // never changed or removed once it has been given.
        if (isset($sent['codes']) && is_array($sent['codes'])) {
            $names['codes'] = $names['codes'] ?? [];
            foreach ($sent['codes'] as $id => $codes) {
                if (!is_array($codes)) continue;
                foreach ($codes as $key => $code) {
                    if (!isset($names['codes'][$id][$key]) && is_string($code) && preg_match('/^[A-Za-z0-9._-]{1,100}$/', $code)) $names['codes'][$id][$key] = $code;
                }
            }
        }
        // REDCap field names by slot: a field keeps the name that it was
        // created with, so deleting another variable or type never renames it.
        if (isset($sent['fields']) && is_array($sent['fields'])) {
            $names['fields'] = $names['fields'] ?? [];
            foreach ($sent['fields'] as $slot => $field) {
                if (!isset($names['fields'][$slot]) && is_string($slot) && preg_match('/^(ego|node|edge)(:[^\s]{1,400})?$/', $slot) && is_string($field) && preg_match('/^[a-z][a-z0-9_]{0,99}$/', $field)) $names['fields'][$slot] = $field;
            }
        }
        $this->archSet($pid, 'architect-names', json_encode($names, JSON_FORCE_OBJECT));
    }

    private function archShouldAutoPublish($pid, $status)
    {
        if ((int)$status['projectStatus'] !== 0 || !$status['canPublish'] || $status['upToDate']) return false;
        // Do not retry a revision whose publication has already failed.
        $failed = $this->archJson($pid, 'architect-publish-error');
        return !$failed || (int)$failed['revision'] !== (int)$status['revision'];
    }

    /**
     * Publishes the saved working copy: builds the .netcanvas file on the
     * server (protocol.json, the stored resources and redcap-names.json),
     * stores it as a REDCap file and makes it the interview's protocol.
     */
    private function archPublishNow($pid, $user_id, $auto)
    {
        $st = $this->archStatus($pid, false);
        if (!$st['canPublish']) return ['error' => $st['publishBlocked'], 'status' => $st];
        $revision = (int)$st['revision'];
        $protocolJson = (string)$this->archGet($pid, 'architect-protocol');
        $protocol = json_decode($protocolJson, true);
        $prev = $this->archJson($pid, 'architect-published');
        $version = (int)($prev['version'] ?? 0) + 1;
        $name = trim(preg_replace('/\s+/', ' ', preg_replace('/[^A-Za-z0-9 _.()-]+/', ' ', (string)($protocol['name'] ?? 'Protocol')))) ?: 'Protocol';
        $file = "$name v$version.netcanvas";
        try {
            // Every resource must be stored: a version refers to the files, it
            // does not copy them.
            $have = $this->archJson($pid, 'architect-resources') ?: [];
            $missing = [];
            foreach (($protocol['assetManifest'] ?? []) as $id => $entry) {
                if (($entry['type'] ?? '') !== 'apikey' && !isset($have[$id])) $missing[] = (string)($entry['name'] ?? $id);
            }
            if ($missing) throw new \Exception('These resources are not stored in REDCap: ' . implode(', ', $missing) . '. Add them again on the Resources page.');
            $info = ['version' => $version, 'revision' => $revision, 'file' => $file, 'at' => date('Y-m-d H:i:s'), 'by' => $user_id, 'auto' => (bool)$auto, 'bytes' => strlen($protocolJson)];
            $info['versionDoc'] = $this->resPublish($pid, $user_id, $protocolJson, $this->archJson($pid, 'architect-names'), $info);
        } catch (\Throwable $e) {
            $this->archSet($pid, 'architect-publish-error', json_encode(['revision' => $revision, 'error' => $e->getMessage()]));
            return ['error' => $e->getMessage(), 'status' => $this->archStatus($pid, false)];
        }
        $docId = $info['versionDoc'];
        $this->archSet($pid, 'architect-published', json_encode($info));
        $this->resDiscardSuperseded($pid);
        $this->archSet($pid, 'architect-publish-error', '');
        if (!$this->archGet($pid, 'interview-instrument')) $this->archSet($pid, 'interview-instrument', $this->archHost($pid));
        $this->log('nc-architect-published', ['version' => $version, 'revision' => $revision, 'version_doc' => (int)$docId, 'file' => $file]);
        \REDCap::logEvent("Network Canvas Architect: published protocol version $version", $file, null, null, null, $pid);
        return ['ok' => true, 'published' => $info, 'status' => $this->archStatus($pid, false)];
    }

    /* ------------------------------------------- settings and housekeeping */

    /** System setting: may Architect write into Draft Mode drafts? (default yes) */
    private function archDraftWrites()
    {
        return $this->getSystemSetting('architect-draft-writes') !== 'no';
    }

    /**
     * REDCap names a new instrument after its form name ("nc_node_person"
     * becomes "Nc Node Person"); a data dictionary cannot set the name. The
     * names that Architect sends ("Network Canvas node: Person") are written
     * into the live dictionary (development) or the draft.
     */
    private function archApplyLabels($pid, $table)
    {
        $labels = $this->archJson($pid, 'architect-labels') ?: [];
        foreach ($labels as $form => $label) {
            $this->query("update $table set form_menu_description = ? where project_id = ? and form_name = ? and form_menu_description is not null and form_menu_description <> ?", [$label, $pid, $form, $label]);
        }
    }

    /** The nc_ instruments that exist when the module first looks keep their rights. */
    private function archRightsBaseline($pid)
    {
        if ($this->archGet($pid, 'architect-rights-forms') !== null) return;
        $Proj = new \Project($pid, true);
        $forms = array_values(array_filter(array_keys($Proj->forms), fn($f) => str_starts_with($f, 'nc_')));
        $this->archSet($pid, 'architect-rights-forms', json_encode($forms));
    }

    private static function archParseRights($s)
    {
        $out = [];
        if (preg_match_all('/\[([^,\]]+),([^\]]*)\]/', (string)$s, $m, PREG_SET_ORDER)) {
            foreach ($m as $x) $out[$x[1]] = $x[2];
        }
        return $out;
    }

    private static function archRightsString($rights)
    {
        $s = '';
        foreach ($rights as $form => $right) $s .= "[$form,$right]";
        return $s;
    }

    /**
     * Gives every user and role the same rights to each new nc_ instrument
     * (data viewing and data export) as they have to the instrument that
     * hosts the interview. REDCap itself gives new instruments to users only
     * in development, never to roles, and in production as the server's
     * "new_form_default_prod_user_access" says (by default, no access).
     * Each instrument is handled once; later changes made on REDCap's User
     * Rights page are kept. Returns the instruments that were handled.
     */
    private function archGrantRights($pid)
    {
        $this->archRightsBaseline($pid);
        $done = $this->archJson($pid, 'architect-rights-forms') ?: [];
        $Proj = new \Project($pid, true);
        $host = $this->archHost($pid);
        if (!isset($Proj->forms[$host])) return [];
        $new = array_values(array_diff(array_filter(array_keys($Proj->forms), fn($f) => str_starts_with($f, 'nc_')), $done));
        if (!$new) return [];
        if (method_exists(\ExternalModules\Project::class, 'copyFormRights')) {
            // REDCap's own user and role updates (logged, DAG kept, Access
            // Control Groups respected). Throws unless the current user has
            // the User Rights privilege: the instruments then wait for a
            // user who has it to open a project page.
            $result = $this->getProject($pid)->copyFormRights($host, $new);
            $refusals = [];
            foreach (['users', 'roles'] as $kind) {
                foreach ($result[$kind] as $who => $r) if ($r !== true) $refusals[] = "$who: " . implode('; ', (array)$r);
            }
            $this->archSet($pid, 'architect-rights-forms', json_encode(array_values(array_merge($done, $new))));
            \REDCap::logEvent('Network Canvas Architect: gave users the same rights to new instruments as to the interview instrument', implode(', ', $new) . " (as $host)" . ($refusals ? '; REDCap refused: ' . implode(' | ', $refusals) : ''), null, null, null, $pid);
            return $new;
        }
        foreach (['redcap_user_rights' => 'username', 'redcap_user_roles' => 'role_id'] as $table => $key) {
            $q = $this->query("select $key as k, data_entry, data_export_instruments from $table where project_id = ?", [$pid]);
            while ($row = $q->fetch_assoc()) {
                $entry = self::archParseRights($row['data_entry']);
                $export = self::archParseRights($row['data_export_instruments']);
                foreach ($new as $form) {
                    if (isset($entry[$host])) $entry[$form] = $entry[$host];
                    if (isset($export[$host])) $export[$form] = $export[$host];
                }
                $this->query("update $table set data_entry = ?, data_export_instruments = ? where project_id = ? and $key = ?", [self::archRightsString($entry), self::archRightsString($export), $pid, $row['k']]);
            }
        }
        $this->archSet($pid, 'architect-rights-forms', json_encode(array_values(array_merge($done, $new))));
        \REDCap::logEvent('Network Canvas Architect: gave users the same rights to new instruments as to the interview instrument', implode(', ', $new) . " (as $host)", null, null, null, $pid);
        return $new;
    }

    /** Field names of the project (live and draft) that are not the module's own. */
    private function archProjectFields($pid)
    {
        $host = $this->archHost($pid);
        $Proj = new \Project($pid, true);
        $names = [];
        foreach ([false, true] as $draft) {
            if ($draft && !((int)$Proj->project['status'] > 0 && (int)$Proj->project['draft_mode'] > 0)) continue;
            foreach (\REDCap::getDataDictionary($pid, 'array', false, null, null, $draft) as $row) {
                if (!$this->archIsModuleRow($row, $host)) $names[$row['field_name']] = true;
            }
        }
        return array_keys($names);
    }

    /**
     * What Architect needs to compare REDCap's fields with the protocol and
     * to predict REDCap's decision on a Draft Mode submission: the live
     * dictionary, the draft, what the stored data says about each field,
     * the record counts and the server's approval rules.
     */
    private function archCompareContext($pid)
    {
        $Proj = new \Project($pid, true);
        $status = (int)$Proj->project['status'];
        $draftMode = (int)$Proj->project['draft_mode'];
        $live = array_values(\REDCap::getDataDictionary($pid, 'array', false, null, null, false));
        $draft = ($status > 0 && $draftMode > 0) ? array_values(\REDCap::getDataDictionary($pid, 'array', false, null, null, true)) : null;
        $table = \REDCap::getDataTable($pid);
        $withData = [];
        $withAnyRow = [];
        $q = $this->query("select field_name, max(value <> '') as has_value from $table where project_id = ? group by field_name", [$pid]);
        while ($r = $q->fetch_assoc()) {
            $withAnyRow[] = $r['field_name'];
            if ((int)$r['has_value'] === 1) $withData[] = $r['field_name'];
        }
        $choiceFields = [];
        foreach ($Proj->metadata as $name => $m) {
            if (in_array($m['element_type'], ['radio', 'select', 'checkbox'], true)) $choiceFields[] = $name;
        }
        $storedValues = [];
        if ($choiceFields) {
            $q = $this->query(
                "select distinct field_name, value from $table where project_id = ? and value <> '' and field_name in (" . implode(',', array_fill(0, count($choiceFields), '?')) . ')',
                array_merge([$pid], $choiceFields)
            );
            while ($r = $q->fetch_assoc()) $storedValues[$r['field_name']][] = $r['value'];
        }
        $repeating = [];
        foreach ($Proj->RepeatingFormsEvents ?? [] as $event => $forms) {
            if (is_array($forms)) foreach ($forms as $form => $label) $repeating[$form] = $label;
        }
        global $auto_prod_changes, $auto_prod_changes_check_identifiers, $identifier_keywords;
        $counts = $this->archRecordCounts($Proj);
        return [
            'status' => $status,
            'draftMode' => $draftMode,
            'live' => $live,
            'draft' => $draft,
            'withData' => $withData,
            'withAnyRow' => $withAnyRow,
            'storedValues' => (object)$storedValues,
            // Two counts, read without writing anything (see archRecordCounts()).
            'recordCount' => $counts['records'],
            'redcapRecordCount' => $counts['redcap'],
            'repeatingForms' => (object)$repeating,
            'policy' => [
                'autoProdChanges' => (string)$auto_prod_changes,
                'checkIdentifiers' => (string)$auto_prod_changes_check_identifiers === '1',
                'identifierKeywords' => array_values(array_filter(array_map('trim', explode(',', (string)$identifier_keywords)))),
            ],
        ];
    }

    /**
     * The project's record count twice:
     *  - records: the records that exist (distinct record IDs in the data
     *    table, the query REDCap itself uses when it counts);
     *  - redcap: the count that Draft Mode approval will use.
     *    Records::getRecordCount() returns the cached count in
     *    redcap_record_counts when a row exists, and counts (and stores the
     *    result) only when there is none. The cached count is not updated
     *    when a public survey or an API import creates a record while
     *    REDCap's record list is not built, which happens when the server
     *    cannot send HTTP requests to its own address (Control Center,
     *    Configuration Check). It can then stay at 0 while records exist.
     * Calling getRecordCount() here would store a count and so create the
     * condition in which it goes out of date; this reads the same values
     * without writing (redcap_record_counts is an internal REDCap table).
     */
    private function archRecordCounts($Proj)
    {
        $pid = (int)$Proj->project_id;
        $events = array_map('intval', array_keys($Proj->eventInfo));
        $records = 0;
        if ($events) {
            $q = $this->query(
                'select count(distinct record) as n from ' . \REDCap::getDataTable($pid)
                . ' where project_id = ? and field_name = ? and event_id in (' . implode(',', array_fill(0, count($events), '?')) . ')',
                array_merge([$pid, $Proj->table_pk], $events)
            );
            $records = (int)$q->fetch_assoc()['n'];
        }
        $q = $this->query('select record_count from redcap_record_counts where project_id = ?', [$pid]);
        $row = $q->fetch_assoc();
        $redcap = ($row && $row['record_count'] !== null) ? (int)$row['record_count'] : $records;
        return ['records' => $records, 'redcap' => $redcap];
    }

    /* ------------------------------------------------ every project page */

    /**
     * New nc_ instruments get user rights as soon as anyone opens a project
     * page (a draft approved by an administrator creates them while
     * Architect is closed). REDCap's Online Designer and Data Dictionary
     * pages say that the nc_ instruments are managed by Architect, because
     * Architect replaces them whenever the protocol changes. Called from the
     * module's redcap_every_page_top (a class method hides a trait's).
     */
    public function archEveryPageTop($project_id)
    {
        if (!$project_id || !defined('PAGE')) return;
        try {
            $this->archGrantRights($project_id);
        } catch (\Throwable $e) {
            // Never break a REDCap page; the next page tries again.
        }
        // In production only administrators may make instruments repeating
        // (framework setFormRepeating()), so new instruments wait for a page
        // view by one, such as the page that follows approving the draft.
        if (method_exists(\ExternalModules\Project::class, 'canSetFormRepeating') && $this->archGet($project_id, 'architect-repeating') && $this->getProject($project_id)->canSetFormRepeating()) {
            try {
                $this->archEnsureRepeating($project_id);
            } catch (\Throwable $e) {
            }
        }
        if (!in_array(PAGE, ['Design/online_designer.php', 'Design/data_dictionary_upload.php'], true)) return;
        $Proj = new \Project($project_id);
        $forms = array_values(array_filter(array_keys($Proj->forms), fn($f) => str_starts_with($f, 'nc_')));
        if (!$forms) return;
        $form = (string)($_GET['page'] ?? '');
        $url = htmlspecialchars($this->getUrl('pages/architect.php'), ENT_QUOTES);
        $link = "<a href=\"$url\" style=\"font-weight:bold\">Network Canvas Architect</a>";
        if (PAGE === 'Design/online_designer.php' && str_starts_with($form, 'nc_')) {
            $title = 'This instrument is managed by Network Canvas Architect.';
            $text = "Its fields are created from the interview protocol. Change the protocol in $link instead: changes that you make here are replaced the next time that the protocol is saved in Architect.";
        } else {
            $label = fn($f) => htmlspecialchars($Proj->forms[$f]['menu'] ?? $f, ENT_QUOTES);
            $list = implode(', ', array_map($label, $forms));
            $host = htmlspecialchars($this->archHost($project_id), ENT_QUOTES);
            $title = 'Some instruments are managed by Network Canvas Architect.';
            $text = "The instruments whose names start with \"nc_\" ($list), and the fields whose names start with \"nc_\" on the \"$host\" instrument, are created from the interview protocol. Change the protocol in $link instead: changes that you make to them here are replaced the next time that the protocol is saved in Architect.";
        }
        echo "<div id=\"nc-managed-warning\" class=\"alert alert-warning\" role=\"note\" style=\"max-width:900px;margin:10px 0;clear:both\"><b>$title</b> $text</div>"
            . "<script>document.addEventListener('DOMContentLoaded',function(){var w=document.getElementById('nc-managed-warning'),h=document.querySelector('#center #sub-nav'),c=document.querySelector('#center');if(!w)return;if(h)h.after(w);else if(c)c.prepend(w);});</script>";
    }
}
