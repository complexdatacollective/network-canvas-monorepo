<?php
namespace NetworkCanvas\NetworkCanvasModule;

/**
 * "Network Canvas export" page (pages/export.php): produces the files Network
 * Canvas itself exports (CSV per entity type, adjacency matrices, GraphML) by
 * running @codaco/network-exporters in the browser on the records the user is
 * allowed to export.
 *
 * REDCap's export rights apply as they do to REDCap's own Data Exports:
 * - per-instrument export rights (0 no access, 1 full, 2 de-identified,
 *   3 remove identifiers): fields REDCap would drop are never sent to the
 *   browser (DataExport::deidFieldsToRemove, the rule REDCap's own export uses);
 * - the record ID is hashed when REDCap would hash it (identifier record ID
 *   field and anything less than full rights on the first instrument);
 * - data access groups limit the records.
 * The network file (nc_network) holds everything, identifiers included, so it
 * is offered only to users with full export rights on the host instrument and
 * every nc_* instrument.
 */
trait ExportTrait
{
    /**
     * The export page is for anyone with export rights on the interview
     * instrument (REDCap's default shows module pages only to Project Design
     * users); every other page keeps the default.
     */
    public function redcap_module_link_check_display($project_id, $link)
    {
        if (($link['key'] ?? '') === 'export' && $project_id) {
            $user = \ExternalModules\ExternalModules::getUsername();
            return $user && $this->exportRights($project_id, $user)['canExport'] ? $link : null;
        }
        return parent::redcap_module_link_check_display($project_id, $link);
    }

    /** Instruments the export reads: the host instrument and the design's nc_* instruments. */
    private function exportForms($Proj, $host)
    {
        $forms = [];
        foreach (array_keys($Proj->forms) as $form) {
            if ($form === $host || str_starts_with($form, 'nc_')) $forms[] = $form;
        }
        return $forms;
    }

    /** The user's export rights, as REDCap's Data Exports apply them. */
    private function exportRights($pid, $user_id)
    {
        $Proj = new \Project($pid);
        $host = $this->getProjectSetting('interview-instrument', $pid);
        $rights = \REDCap::getUserRights($user_id)[$user_id] ?? null;
        $super = \UserRights::isSuperUserNotImpersonator();
        $formsExport = [];
        foreach (array_keys($Proj->forms) as $form) {
            $formsExport[$form] = $super ? '1' : (string)($rights['forms_export'][$form] ?? '0');
        }
        $forms = $this->exportForms($Proj, $host);
        $removed = \DataExport::deidFieldsToRemove($pid, [], $formsExport, true);
        $fullEverywhere = true;
        foreach ($forms as $f) if ($formsExport[$f] !== '1') $fullEverywhere = false;
        $firstRight = $formsExport[$Proj->firstForm] ?? '0';
        return [
            'host' => $host,
            'recordIdField' => $Proj->table_pk,
            'forms' => array_map(fn($f) => ['form' => $f, 'label' => strip_tags($Proj->forms[$f]['menu'] ?? $f), 'right' => $formsExport[$f]], $forms),
            'canExport' => $host && ($formsExport[$host] ?? '0') !== '0',
            'removedFields' => array_values(array_filter($removed, fn($f) => in_array($Proj->metadata[$f]['form_name'] ?? '', $forms, true))),
            'hashRecordId' => !$super && $Proj->table_pk_phi && (int)$firstRight > 1,
            'networkFileAllowed' => $fullEverywhere,
            'groupId' => (!$super && !empty($rights['group_id'])) ? (int)$rights['group_id'] : null,
        ];
    }

    /** Page context: rights and the records that hold a finished interview. */
    public function exportContext($pid, $user_id)
    {
        $r = $this->exportRights($pid, $user_id);
        $records = [];
        if ($r['canExport']) {
            $data = \REDCap::getData([
                'project_id' => $pid, 'return_format' => 'array',
                'fields' => [$r['recordIdField'], 'nc_status', 'nc_finished', 'nc_session_id', 'nc_network'],
                'groups' => $r['groupId'] ? [$r['groupId']] : [],
            ]);
            $Proj = new \Project($pid);
            $names = $Proj->longitudinal ? $Proj->getUniqueEventNames() : [];
            foreach ($data as $record => $events) {
                if (!$Proj->longitudinal) {
                    $row = reset($events);
                    if (!is_array($row)) continue;
                    $records[] = [
                        'record' => (string)$record,
                        'finished' => ($row['nc_status'] ?? '') === '2',
                        'networkFile' => ($row['nc_network'] ?? '') !== '',
                    ];
                    continue;
                }
                // Longitudinal: one interview per event (wave) that has one.
                foreach ($events as $eventId => $row) {
                    if (!is_array($row) || !isset($names[$eventId]) || ($row['nc_status'] ?? '') === '') continue;
                    $records[] = [
                        'record' => (string)$record,
                        'event' => $names[$eventId],
                        'eventLabel' => $Proj->eventInfo[$eventId]['name'] ?? '',
                        'finished' => ($row['nc_status'] ?? '') === '2',
                        'networkFile' => ($row['nc_network'] ?? '') !== '',
                    ];
                }
            }
        }
        unset($r['groupId']);
        return $r + ['pid' => (int)$pid, 'records' => $records];
    }

    private function exportAjax($action, $payload, $pid, $user_id)
    {
        if (!$user_id) return ['error' => 'Not signed in.'];
        $r = $this->exportRights($pid, $user_id);
        if (!$r['canExport']) return ['error' => 'You have no export rights on the interview instrument.'];
        $t0 = microtime(true);
        // The codebook is what the export needs: API keys are withheld (SecretTrait.php).
        if ($action === 'export-protocol') return $this->protocolPayload($pid, $t0, 'none');
        // The kept versions of the protocol, for network files that an
        // earlier version wrote (the browser matches them by hash).
        if ($action === 'export-versions') return ['versions' => $this->resKeptVersions($pid)];
        if ($action === 'export-version') return $this->resVersionPayload($pid, (int)($payload['doc'] ?? 0), $t0);
        if ($action !== 'export-records') return ['error' => 'Unknown action'];

        $Proj = new \Project($pid);
        // The selected interviews: a record, and in a longitudinal project
        // its unique event name. The selection is applied here, before the
        // record IDs are hashed, so the browser never needs the original
        // ID of a hashed record (or the other way round).
        $eventNames = $Proj->longitudinal ? $Proj->getUniqueEventNames() : [];
        $byEvent = [];
        foreach ((array)($payload['interviews'] ?? []) as $interview) {
            if (!is_array($interview) || !isset($interview['record']) || !is_scalar($interview['record'])) continue;
            $event = $Proj->longitudinal ? (string)($interview['event'] ?? '') : '';
            if ($Proj->longitudinal && !in_array($event, $eventNames, true)) continue;
            $byEvent[$event][(string)$interview['record']] = true;
        }
        if (!$byEvent) return ['error' => 'Select at least one interview.'];
        $wanted = [];
        foreach ($byEvent as $records) $wanted += $records;
        $wanted = array_map('strval', array_keys($wanted));
        $source = ($payload['source'] ?? 'fields') === 'file' ? 'file' : 'fields';
        if ($source === 'file' && !$r['networkFileAllowed']) {
            return ['error' => 'The network file contains every answer, identifiers included: it needs full export rights on the interview instrument and every nc_ instrument.'];
        }
        // The fields REDCap's own export would give this user.
        $fields = [];
        foreach ($Proj->metadata as $field => $m) {
            if (!in_array($m['form_name'], array_column($r['forms'], 'form'), true)) continue;
            if (in_array($field, $r['removedFields'], true)) continue;
            if ($m['element_type'] === 'descriptive') continue;
            $fields[] = $field;
        }
        if (!in_array($r['recordIdField'], $fields, true)) array_unshift($fields, $r['recordIdField']);
        $rows = [];
        foreach ($byEvent as $event => $records) {
            $json = \REDCap::getData([
                'project_id' => $pid, 'return_format' => 'json',
                'records' => array_map('strval', array_keys($records)), 'fields' => $fields,
                'events' => $event === '' ? [] : [$event],
                'groups' => $r['groupId'] ? [$r['groupId']] : [],
                'hashRecordID' => $r['hashRecordId'],
            ]);
            array_push($rows, ...(json_decode($json, true) ?: []));
        }
        // Times as ISO 8601 (the server's time zone), for the exporter's session columns.
        foreach ($rows as &$row) {
            foreach (['nc_started', 'nc_finished'] as $f) {
                if (!empty($row[$f])) $row[$f . '_iso'] = date('c', strtotime($row[$f]));
            }
        }
        unset($row);

        $files = [];
        if ($r['networkFileAllowed']) {
            // The "fields" source uses the file only for what fields cannot
            // hold (attributes from external data, encrypted answers, the
            // order of nodes and edges). The files are keyed as the rows are: by the record ID,
            // hashed by REDCap in the same way when this user's rights hash
            // it (full rights on the interview do not mean full rights on the
            // first instrument), and in a longitudinal project by the unique
            // event name.
            $names = $Proj->longitudinal ? $Proj->getUniqueEventNames() : [];
            foreach ($byEvent as $event => $records) {
                $docs = \REDCap::getData(['project_id' => $pid, 'return_format' => 'array',
                    'records' => array_map('strval', array_keys($records)), 'fields' => [$r['recordIdField'], 'nc_network'],
                    'events' => $event === '' ? [] : [$event],
                    'groups' => $r['groupId'] ? [$r['groupId']] : [],
                    'hashRecordID' => $r['hashRecordId']]);
                foreach ($docs as $record => $events) {
                    foreach ($events as $eventId => $values) {
                        $docId = (string)(is_array($values) ? ($values['nc_network'] ?? '') : '');
                        if ($docId === '' || !ctype_digit($docId)) continue;
                        [, , $contents] = \REDCap::getFile((int)$docId);
                        $files[$Proj->longitudinal ? (string)$record . '|' . ($names[$eventId] ?? '') : (string)$record] = json_decode($contents, true);
                        if (!$Proj->longitudinal) break;
                    }
                }
            }
        }
        \REDCap::logEvent('Network Canvas export', 'source = ' . $source . "\nrecords = " . count(array_unique(array_column($rows, $r['recordIdField']))) . "\nremoved fields = " . implode(', ', $r['removedFields']), null, null, null, $pid);
        return ['rows' => $rows, 'files' => (object)$files, 'source' => $source, 'ms' => $this->ms($t0)];
    }
}
