<?php
namespace NetworkCanvas\NetworkCanvasModule;

/**
 * Prototype: protocol resources (images, video, audio, rosters, map layers)
 * stored as REDCap files (edocs), one file per distinct content.
 *
 *   nc-resources        project setting: {sha256: {doc, size, type, name}}.
 *                       Each file is stored once (REDCap::storeFile), so it
 *                       lives wherever the server keeps files (local disk, S3,
 *                       Azure, Google Cloud Storage, WebDAV).
 *   architect-resources the working copy's resources: {assetId: sha256}
 *   nc-versions         published versions that are kept:
 *                       [{version, doc, auto, hashes}]; each `doc` is a small
 *                       JSON edoc: {format, name, id, protocol (protocol.json
 *                       as text), names, assets: {assetId: sha256}}
 *   protocol-current    the version that interviews use: {doc, from}. `from`
 *                       is the protocol-file edoc that it was imported from;
 *                       a different protocol-file (a new upload in the module
 *                       settings) is imported on the next request.
 *
 * Files reach the browser through REDCap's own file download
 * (DataEntry/file_download.php), where it supports byte ranges and
 * revalidation (Files::sendDownloadRangeHeaders): the link that
 * Files::getDownloadLink makes, through the survey endpoint with the
 * participant's survey hash in a survey. Older REDCap: from pages/resource.php
 * (a no-auth module page) by signed address: HMAC(pid, sha256, expiry). Either
 * address is handed out only by requests that REDCap has already authorised
 * (the interview's survey or record context, or a signed-in user with Project
 * Design or export rights).
 */
trait ResourceTrait
{
    private static $RES_TYPES = [
        'mp4' => 'video/mp4', 'm4v' => 'video/mp4', 'mov' => 'video/quicktime', 'webm' => 'video/webm', 'ogv' => 'video/ogg',
        'mp3' => 'audio/mpeg', 'm4a' => 'audio/mp4', 'aac' => 'audio/aac', 'wav' => 'audio/wav', 'oga' => 'audio/ogg', 'ogg' => 'audio/ogg',
        'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp', 'svg' => 'image/svg+xml', 'bmp' => 'image/bmp',
        'csv' => 'text/csv; charset=utf-8', 'json' => 'application/json', 'geojson' => 'application/geo+json',
    ];
    /** Signed addresses stay the same for 30 days (so browsers can cache) and expire after 30 to 60 days. */
    private static $RES_PERIOD = 2592000;
    /** Superseded version documents, deleted once no setting names them (resDiscardSuperseded). */
    private $resSuperseded = [];

    /* -------------------------------------------------------- registry */

    private function resJson($pid, $key)
    {
        $v = $this->getProjectSetting($key, $pid);
        return is_string($v) && $v !== '' ? json_decode($v, true) : null;
    }

    private function resPut($pid, $key, $value)
    {
        $this->setProjectSetting($key, $value === null ? null : json_encode($value, JSON_UNESCAPED_SLASHES), $pid);
    }

    private function resLocked($pid, $fn)
    {
        $name = "nc-resources-$pid";
        $got = $this->query('select get_lock(?, 60) as l', [$name])->fetch_assoc()['l'] ?? 0;
        if ((int)$got !== 1) throw new \Exception('Another change to the resources is in progress. Please try again.');
        try {
            return $fn();
        } finally {
            $this->query('select release_lock(?)', [$name]);
        }
    }

    private function resType($name)
    {
        $ext = strtolower(pathinfo((string)$name, PATHINFO_EXTENSION));
        return self::$RES_TYPES[$ext] ?? 'application/octet-stream';
    }

    /** Stores a file once per content: returns its sha256. Call inside resLocked. */
    private function resStore($pid, $path, $name, $hash = null)
    {
        $hash = $hash ?: hash_file('sha256', $path);
        $reg = $this->resJson($pid, 'nc-resources') ?: [];
        if (isset($reg[$hash])) return $hash;
        $safe = preg_replace('/[^A-Za-z0-9 _.()-]+/', '_', basename((string)$name)) ?: 'resource';
        $doc = \REDCap::storeFile($path, $pid, $safe);
        if (!$doc) throw new \Exception("REDCap could not store the file $safe (is its file type allowed on this server?).");
        $reg[$hash] = ['doc' => (int)$doc, 'size' => filesize($path), 'type' => $this->resType($safe), 'name' => $safe, 'at' => date('Y-m-d H:i:s')];
        $this->resPut($pid, 'nc-resources', $reg);
        return $hash;
    }

    /* ------------------------------------------------- signed addresses */

    private function resKey()
    {
        return hash_hmac('sha256', 'nc-resource-key', $GLOBALS['salt'] . '|' . $this->PREFIX, true);
    }

    private function resSign($pid, $hash, $exp)
    {
        return substr(hash_hmac('sha256', "$pid|$hash|$exp", $this->resKey()), 0, 32);
    }

    private function resBaseUrl($pid)
    {
        // The version-less address (api/?type=module…), so cached files stay
        // valid across REDCap upgrades.
        $url = preg_replace('/&pid=\d+/', '', $this->getUrl('pages/resource.php', true, true));
        return $url . '&pid=' . (int)$pid;
    }

    private function resUrl($pid, $hash)
    {
        $exp = (intdiv(time(), self::$RES_PERIOD) + 2) * self::$RES_PERIOD;
        return $this->resBaseUrl($pid) . "&h=$hash&e=$exp&t=" . $this->resSign($pid, $hash, $exp);
    }

    /** Whether REDCap's file download serves byte ranges and revalidation, and makes links for survey participants. */
    private function resCoreDownloads()
    {
        return method_exists(\Files::class, 'sendDownloadRangeHeaders');
    }

    /**
     * REDCap's download link for a stored file. Its extra hash is encrypted
     * afresh each time, so the first one is kept in the registry (`link2`):
     * the address, and so the browser's copy, stay the same.
     */
    private function resCoreUrl($pid, $doc, $link2, $surveyHash)
    {
        $url = \Files::getDownloadLink($doc, $pid, false, $surveyHash ?: null);
        return preg_replace('/([?&]doc_id_hash2=)[^&]*/', '${1}' . rawurlencode($link2), $url);
    }

    /** {assetId: sha256} → {assetId: {hash, size, type, url}} for files that exist. */
    private function resManifest($pid, $map, $surveyHash = null)
    {
        $reg = $this->resJson($pid, 'nc-resources') ?: [];
        $core = $this->resCoreDownloads();
        if ($core && array_filter((array)$map, fn($h) => isset($reg[$h]) && !isset($reg[$h]['link2']))) {
            $reg = $this->resLocked($pid, function () use ($pid) {
                $reg = $this->resJson($pid, 'nc-resources') ?: [];
                foreach ($reg as $hash => $r) {
                    if (isset($r['link2'])) continue;
                    parse_str((string)parse_url(\Files::getDownloadLink((int)$r['doc'], $pid), PHP_URL_QUERY), $q);
                    $reg[$hash]['link2'] = $q['doc_id_hash2'];
                }
                $this->resPut($pid, 'nc-resources', $reg);
                return $reg;
            });
        }
        $out = [];
        foreach (($map ?: []) as $id => $hash) {
            if (!isset($reg[$hash])) continue;
            $url = $core ? $this->resCoreUrl($pid, (int)$reg[$hash]['doc'], $reg[$hash]['link2'], $surveyHash) : $this->resUrl($pid, $hash);
            $out[$id] = ['hash' => $hash, 'size' => $reg[$hash]['size'], 'type' => $reg[$hash]['type'], 'url' => $url];
        }
        return $out;
    }

    /* ---------------------------------------------------- versions */

    private function resWriteVersion($pid, $doc)
    {
        $doc['format'] = 'nc-redcap-protocol-version/1';
        // API keys are stored encrypted (SecretTrait.php).
        if (isset($doc['protocol'])) $doc['protocol'] = $this->secSealProtocol($pid, (string)$doc['protocol']);
        $tmp = $this->createTempFile();
        file_put_contents($tmp, json_encode($doc, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        $name = trim(preg_replace('/\s+/', ' ', preg_replace('/[^A-Za-z0-9 _.()-]+/', ' ', (string)($doc['file'] ?? 'protocol')))) ?: 'protocol';
        $id = \REDCap::storeFile($tmp, $pid, "$name.json");
        if (!$id) throw new \Exception('REDCap could not store the protocol version.');
        return (int)$id;
    }

    private function resReadVersion($docId)
    {
        $f = \REDCap::getFile($docId);
        if (!$f) return null;
        $v = json_decode($f[2], true);
        return is_array($v) && ($v['format'] ?? '') === 'nc-redcap-protocol-version/1' ? $v : null;
    }

    /** Adds a version to the kept list and removes what an automatic one supersedes. */
    private function resKeepVersion($pid, $entry)
    {
        $versions = $this->resJson($pid, 'nc-versions') ?: [];
        $Proj = new \Project($pid);
        if (!empty($entry['auto']) && (int)$Proj->project['status'] === 0) {
            // In development each automatic publication replaces the previous
            // automatic one (interviews in development are test interviews).
            $versions = array_values(array_filter($versions, function ($v) {
                if (empty($v['auto'])) return true;
                $this->resSuperseded[] = (int)$v['doc'];
                return false;
            }));
        }
        $versions[] = $entry;
        $this->resPut($pid, 'nc-versions', $versions);
    }

    /** Marks files that nothing refers to as deleted (REDCap's cron removes them). */
    private function resCollect($pid)
    {
        $keep = array_values($this->resJson($pid, 'architect-resources') ?: []);
        foreach ($this->resJson($pid, 'nc-versions') ?: [] as $v) $keep = array_merge($keep, $v['hashes'] ?? []);
        $keep = array_flip($keep);
        $reg = $this->resJson($pid, 'nc-resources') ?: [];
        $removed = [];
        $docs = [];
        foreach ($reg as $hash => $r) {
            if (isset($keep[$hash])) continue;
            $docs[] = (int)$r['doc'];
            unset($reg[$hash]);
            $removed[] = $r['name'];
        }
        if ($removed) {
            $this->resPut($pid, 'nc-resources', $reg);
            foreach ($docs as $doc) $this->resDeleteFile($pid, $doc);
            $this->log('nc-resources-removed', ['files' => implode(', ', $removed)]);
        }
        return $removed;
    }

    /**
     * Marks a module-owned file as deleted. With the framework's deleteFile, a
     * file that something still uses (another setting, a field, an
     * attachment) is kept, and the module log says why.
     */
    private function resDeleteFile($pid, $doc)
    {
        if (method_exists($this->framework, 'deleteFile')) {
            try {
                $this->framework->deleteFile((int)$doc, (int)$pid);
            } catch (\Throwable $e) {
                $this->log('nc-file-kept', ['doc_id' => (int)$doc, 'reason' => $e->getMessage()]);
            }
            return;
        }
        \Files::deleteFileByDocId((int)$doc, (int)$pid);
    }

    /** Deletes the version documents that resKeepVersion superseded, after the settings that named them have changed. */
    private function resDiscardSuperseded($pid)
    {
        $docs = $this->resSuperseded;
        $this->resSuperseded = [];
        foreach ($docs as $doc) $this->resDeleteFile($pid, $doc);
    }

    /* ---------------------------------------------- legacy imports */

    /** Local path of an edoc's bytes (a temporary copy for cloud storage). */
    private function resLocalCopy($docId)
    {
        if (in_array((string)$GLOBALS['edoc_storage_option'], ['0', '3'], true)) {
            $p = $this->getEdocPath($docId);
            if (is_file($p)) return [$p, false];
        }
        $f = \REDCap::getFile($docId);
        if (!$f) throw new \Exception("File $docId could not be read.");
        $tmp = $this->createTempFile();
        file_put_contents($tmp, $f[2]);
        return [$tmp, true];
    }

    /** Copies one zip entry to a temporary file. */
    private function resZipEntry(\ZipArchive $zip, $entry)
    {
        $in = $zip->getStream($entry);
        if (!$in) return null;
        $tmp = $this->createTempFile();
        $out = fopen($tmp, 'wb');
        stream_copy_to_stream($in, $out);
        fclose($in);
        fclose($out);
        return $tmp;
    }

    /** A .netcanvas edoc → its protocol.json (text), redcap-names.json and resources (stored). */
    private function resImportNetcanvas($pid, $docId)
    {
        [$path] = $this->resLocalCopy($docId);
        $zip = new \ZipArchive();
        if ($zip->open($path) !== true) throw new \Exception('The protocol file is not a .netcanvas archive.');
        $protocolJson = $zip->getFromName('protocol.json');
        $protocol = is_string($protocolJson) ? json_decode($protocolJson, true) : null;
        if (!is_array($protocol)) throw new \Exception('The protocol file has no protocol.json.');
        $namesJson = $zip->getFromName('redcap-names.json');
        $assets = [];
        foreach (($protocol['assetManifest'] ?? []) as $id => $def) {
            if (($def['type'] ?? '') === 'apikey' || empty($def['source'])) continue;
            $tmp = $this->resZipEntry($zip, 'assets/' . $def['source']);
            if ($tmp === null) continue; // a missing file stays missing, as in Architect
            $assets[$id] = $this->resStore($pid, $tmp, $def['source']);
        }
        $zip->close();
        [, $fileName] = \REDCap::getFile($docId) ?: [null, 'protocol'];
        return [
            'name' => preg_replace('/\.netcanvas$/i', '', (string)$fileName),
            'protocol' => $protocolJson,
            'names' => is_string($namesJson) ? json_decode($namesJson, true) : null,
            'assets' => $assets,
        ];
    }

    /** Architect's earlier resource archive (index.json + assets/<id>) → {assetId: sha256}. */
    private function resImportArchive($pid, $docId, $protocol)
    {
        [$path] = $this->resLocalCopy($docId);
        $zip = new \ZipArchive();
        if ($zip->open($path) !== true) return [];
        $index = json_decode((string)$zip->getFromName('index.json'), true) ?: [];
        $out = [];
        foreach ($index as $e) {
            $id = (string)($e['id'] ?? '');
            $tmp = $id === '' ? null : $this->resZipEntry($zip, "assets/$id");
            if ($tmp === null) continue;
            $source = $protocol['assetManifest'][$id]['source'] ?? ($e['name'] ?? $id);
            $out[$id] = $this->resStore($pid, $tmp, $source);
        }
        $zip->close();
        return $out;
    }

    /**
     * Brings a project stored the earlier way (one resource archive per
     * revision, one .netcanvas per published version) into this layout, and
     * imports a newly uploaded protocol-file. Idempotent; cheap when there is
     * nothing to do. Then encrypts API keys stored in plain text (SecretTrait).
     */
    private function resMigrate($pid)
    {
        $this->resMigrateLayout($pid);
        $this->secMigrate($pid);
    }

    private function resMigrateLayout($pid)
    {
        $fileDoc = (int)$this->getProjectSetting('protocol-file', $pid);
        $current = $this->resJson($pid, 'protocol-current');
        $archiveDoc = (int)$this->getProjectSetting('architect-assets-doc', $pid);
        $needsFile = $fileDoc && (int)($current['from'] ?? 0) !== $fileDoc;
        if (!$needsFile && !$archiveDoc) return;
        $this->resLocked($pid, function () use ($pid) {
            $fileDoc = (int)$this->getProjectSetting('protocol-file', $pid);
            $current = $this->resJson($pid, 'protocol-current');
            $published = $this->resJson($pid, 'architect-published');
            // 1. The working copy's resource archive.
            $archiveDoc = (int)$this->getProjectSetting('architect-assets-doc', $pid);
            if ($archiveDoc) {
                $protocol = json_decode((string)$this->getProjectSetting('architect-protocol', $pid), true) ?: [];
                $this->resPut($pid, 'architect-resources', $this->resImportArchive($pid, $archiveDoc, $protocol));
                $this->setProjectSetting('architect-assets-doc', null, $pid);
                $this->resDeleteFile($pid, $archiveDoc);
                $this->log('nc-resources-migrated', ['what' => 'working copy', 'doc_id' => $archiveDoc]);
            }
            // 2. The interview protocol file (uploaded, or published by Architect before this change).
            if ($fileDoc && (int)($current['from'] ?? 0) !== $fileDoc) {
                $imp = $this->resImportNetcanvas($pid, $fileDoc);
                $byArchitect = $published && (int)($published['docId'] ?? 0) === $fileDoc;
                $doc = $this->resWriteVersion($pid, [
                    'name' => $byArchitect ? preg_replace('/ v\d+$/', '', $imp['name']) : $imp['name'],
                    'file' => $imp['name'],
                    // The address the interview has always used for this file,
                    // so that nothing about a resumed interview changes.
                    'id' => "redcap:$pid:$fileDoc",
                    'protocol' => $imp['protocol'],
                    'names' => $imp['names'],
                    'assets' => $imp['assets'],
                ]);
                $entry = ['version' => (int)($byArchitect ? $published['version'] : 0), 'doc' => $doc, 'auto' => false, 'hashes' => array_values($imp['assets']), 'at' => date('Y-m-d H:i:s'), 'from' => $fileDoc];
                $this->resKeepVersion($pid, $entry);
                if ($byArchitect) {
                    // Architect's own publication: the version document replaces
                    // it, and earlier automatic publications are not kept.
                    $published['versionDoc'] = $doc;
                    unset($published['docId']);
                    $this->resPut($pid, 'architect-published', $published);
                    $this->setProjectSetting('protocol-file', null, $pid);
                    $this->resPut($pid, 'protocol-current', ['doc' => $doc, 'from' => 0]);
                    $old = $this->queryLogs('select log_id, doc_id where project_id = ? and message = ?', [$pid, 'nc-architect-published']);
                    while ($r = $old->fetch_assoc()) {
                        if ($r['doc_id']) $this->resDeleteFile($pid, (int)$r['doc_id']);
                    }
                } else {
                    // The researcher's own upload is kept as it is.
                    $this->resPut($pid, 'protocol-current', ['doc' => $doc, 'from' => $fileDoc]);
                }
                $this->log('nc-resources-migrated', ['what' => $byArchitect ? 'published version' : 'uploaded protocol', 'doc_id' => $fileDoc, 'version_doc' => $doc, 'files' => count($imp['assets'])]);
            }
            $this->resCollect($pid);
            $this->resDiscardSuperseded($pid);
        });
    }

    /* ---------------------------------------------- what pages load */

    /**
     * The protocol that interviews use: protocol.json as text, the REDCap
     * name parts, and a signed address for each resource. Replaces sending
     * the whole .netcanvas file.
     */
    private function resPayload($pid, $t0, $keys = 'stages', $surveyHash = null)
    {
        $this->resMigrate($pid);
        $current = $this->resJson($pid, 'protocol-current');
        if (!$current) return ['error' => 'No protocol uploaded in the module settings.'];
        $v = $this->resReadVersion((int)$current['doc']);
        if (!$v) return ['error' => 'The protocol version could not be read.'];
        return [
            'name' => $v['name'],
            'id' => $v['id'] ?? "redcap:$pid:{$current['doc']}",
            // API keys: 'stages' (interviews), 'all' (Architect) or 'none' (SecretTrait).
            'protocol' => $this->secOpenProtocol($pid, $v['protocol'], $keys),
            'names' => $v['names'] ?? null,
            'assets' => $this->resManifest($pid, $v['assets'] ?? [], $surveyHash),
            'ms' => (int)round((microtime(true) - $t0) * 1000),
        ];
    }

    /** The published versions that are kept: [{doc, version, at, current}], oldest first. */
    private function resKeptVersions($pid)
    {
        $current = $this->resJson($pid, 'protocol-current');
        $out = [];
        foreach ($this->resJson($pid, 'nc-versions') ?: [] as $v) {
            $out[] = [
                'doc' => (int)$v['doc'],
                'version' => (int)($v['version'] ?? 0),
                'at' => (string)($v['at'] ?? ''),
                'current' => $current && (int)$current['doc'] === (int)$v['doc'],
            ];
        }
        return $out;
    }

    /** One kept version's protocol.json, as resPayload gives it, without API keys or resources. */
    private function resVersionPayload($pid, $doc, $t0)
    {
        if (!in_array($doc, array_column($this->resKeptVersions($pid), 'doc'), true)) return ['error' => 'That version of the protocol is not kept.'];
        $v = $this->resReadVersion($doc);
        if (!$v) return ['error' => 'The protocol version could not be read.'];
        return [
            'name' => $v['name'],
            'id' => $v['id'] ?? "redcap:$pid:$doc",
            'protocol' => $this->secOpenProtocol($pid, $v['protocol'], 'none'),
            'names' => $v['names'] ?? null,
            'assets' => (object)[],
            'ms' => (int)round((microtime(true) - $t0) * 1000),
        ];
    }

    /* ---------------------------------------------- pages/resource.php */

    public function resServe()
    {
        $pid = (int)($_GET['pid'] ?? 0);
        $hash = (string)($_GET['h'] ?? '');
        $exp = (int)($_GET['e'] ?? 0);
        $sig = (string)($_GET['t'] ?? '');
        $fail = function ($code) {
            http_response_code($code);
            header('Content-Type: text/plain');
            header('Cache-Control: no-store');
            exit($code === 404 ? 'Not found' : 'Forbidden');
        };
        if (!$pid || !preg_match('/^[0-9a-f]{64}$/', $hash) || $exp < time() || !hash_equals($this->resSign($pid, $hash, $exp), $sig)) $fail(403);
        // Rebuilt from its bytes, so the static analysis sees a value that cannot carry anything but hex.
        $hash = bin2hex(hex2bin($hash));
        $r =($this->resJson($pid, 'nc-resources') ?: [])[$hash] ?? null;
        if (!$r) $fail(404);
        // Parallel range requests must not wait for each other on the PHP session lock.
        if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
        $etag = "\"$hash\"";
        header_remove('Pragma');
        header_remove('Expires');
        header('Cache-Control: private, max-age=31536000, immutable');
        header("ETag: $etag");
        header('Accept-Ranges: bytes');
        header('X-Content-Type-Options: nosniff');
        header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox");
        header('Cross-Origin-Resource-Policy: same-origin');
        if (in_array(trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')), [$etag, "\"$hash-gz\""], true)) {
            http_response_code(304);
            exit;
        }
        [$path, $temp] = $this->resServePath($hash, $r);
        if (!$path) $fail(404);
        $range = (string)($_SERVER['HTTP_RANGE'] ?? '');
        // Text (rosters, map layers) is sent compressed when the browser
        // accepts it (a 5.9 MB GeoJSON file becomes 2 MB); media is already
        // compressed and is sent as it is, with ranges for seeking.
        if (preg_match('#^(text/|application/(json|geo\+json)|image/svg)#', $r['type'])) {
            header('Vary: Accept-Encoding');
            if (str_contains((string)($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''), 'gzip')) {
                $range = '';
                $gz = APP_PATH_TEMP . date('YmdHis') . "_nc_resource_$hash.gz";
                $cached = glob(APP_PATH_TEMP . "*_nc_resource_$hash.gz") ?: [];
                if ($cached) {
                    $gz = $cached[0];
                } else {
                    file_put_contents("$gz.part", gzencode(file_get_contents($path), 6));
                    rename("$gz.part", $gz);
                }
                $path = $gz;
                header('Content-Encoding: gzip');
                header("ETag: \"$hash-gz\"");
            }
        }
        $size = filesize($path);
        $start = 0;
        $end = $size - 1;
        if ($range !== '' && preg_match('/^bytes=(\d*)-(\d*)$/', trim($range), $m) && ($m[1] !== '' || $m[2] !== '')) {
            if ($m[1] === '') {
                $start = max(0, $size - (int)$m[2]);
            } else {
                $start = (int)$m[1];
                if ($m[2] !== '') $end = min($end, (int)$m[2]);
            }
            if ($start > $end || $start >= $size) {
                http_response_code(416);
                header("Content-Range: bytes */$size");
                exit;
            }
            http_response_code(206);
            header("Content-Range: bytes $start-$end/$size");
        }
        if (function_exists('apache_setenv')) @apache_setenv('no-gzip', '1');
        header('Content-Type: ' . $r['type']);
        header('Content-Length: ' . ($end - $start + 1));
        header('Content-Disposition: inline; filename="' . str_replace('"', '', $r['name']) . '"');
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') exit;
        set_time_limit(0);
        while (ob_get_level() > 0) ob_end_clean();
        $fh = fopen($path, 'rb');
        fseek($fh, $start);
        $left = $end - $start + 1;
        while ($left > 0 && !feof($fh) && !connection_aborted()) {
            $chunk = fread($fh, min(1048576, $left));
            if ($chunk === false || $chunk === '') break;
            echo $chunk;
            flush();
            $left -= strlen($chunk);
        }
        fclose($fh);
        exit;
    }

    /**
     * A readable local path for a stored file. Local storage: the edoc itself.
     * Cloud storage (S3, Azure, Google, WebDAV): a copy in REDCap's temp
     * folder, kept while REDCap keeps temp files (its cron removes them after
     * an hour), so that a video's range requests do not each download it.
     */
    private function resServePath($hash, $r)
    {
        if (in_array((string)$GLOBALS['edoc_storage_option'], ['0', '3'], true)) {
            $p = $this->getEdocPath((int)$r['doc']);
            return [is_file($p) ? $p : null, false];
        }
        $tmp = APP_PATH_TEMP . date('YmdHis') . "_nc_resource_$hash";
        foreach (glob(APP_PATH_TEMP . "*_nc_resource_$hash") ?: [] as $cached) {
            if (filesize($cached) === (int)$r['size']) return [$cached, true];
        }
        $f = \REDCap::getFile((int)$r['doc']);
        if (!$f) return [null, false];
        file_put_contents($tmp . '.part', $f[2]);
        rename($tmp . '.part', $tmp);
        return [$tmp, true];
    }

    /* ----------------------------------------- pages/resource-upload.php */

    /**
     * Architect uploads a resource here, as multipart form data in pieces
     * smaller than PHP's post_max_size and upload_max_filesize: hash (sha256
     * of the whole file), size, offset, name, and the piece as `chunk`. The
     * pieces are put together in REDCap's temp folder; the last one stores the
     * file (once per content).
     */
    public function resUpload()
    {
        header('Content-Type: application/json');
        header('Cache-Control: no-store');
        $pid = (int)$this->getProjectId();
        $out = function ($v) {
            echo json_encode($v);
            exit;
        };
        try {
            if (!$pid || !$this->isAuthenticated() || !$this->getUser()->hasDesignRights($pid)) $out(['error' => 'Project Design rights are required.']);
            if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') $out(['error' => 'POST only.']);
            $hash = strtolower((string)($_POST['hash'] ?? ''));
            $size = (int)($_POST['size'] ?? -1);
            $offset = (int)($_POST['offset'] ?? -1);
            $name = (string)($_POST['name'] ?? 'resource');
            if (!preg_match('/^[0-9a-f]{64}$/', $hash) || $size < 0 || $offset < 0) $out(['error' => 'Bad upload.']);
            // Rebuilt from its bytes, so the static analysis sees a value that cannot carry anything but hex.
            $hash = bin2hex(hex2bin($hash));
            $out($this->resLocked($pid, function () use ($pid, $hash, $size, $offset, $name) {
                $reg = $this->resJson($pid, 'nc-resources') ?: [];
                if (isset($reg[$hash])) return ['ok' => true, 'stored' => true, 'had' => true];
                $part = APP_PATH_TEMP . "nc_upload_{$pid}_$hash.part";
                $have = is_file($part) ? filesize($part) : 0;
                if ($offset !== $have) return ['ok' => true, 'offset' => $have];
                $f = $_FILES['chunk'] ?? null;
                if (!$f || !is_uploaded_file($f['tmp_name'])) return ['error' => 'No file was received (check upload_max_filesize).'];
                file_put_contents($part, file_get_contents($f['tmp_name']), FILE_APPEND);
                $have = filesize($part);
                if ($have < $size) return ['ok' => true, 'offset' => $have];
                if ($have > $size || hash_file('sha256', $part) !== $hash) {
                    unlink($part);
                    return ['error' => 'The uploaded file did not arrive intact. Try again.'];
                }
                $this->resStore($pid, $part, $name, $hash);
                @unlink($part);
                return ['ok' => true, 'stored' => true];
            }));
        } catch (\Throwable $e) {
            $out(['error' => $e->getMessage()]);
        }
    }

    /* ----------------------------------------- .netcanvas on demand */

    /**
     * The protocol that interviews use as a .netcanvas file, put together
     * when asked for (Architect's own export format: protocol.json with each
     * resource's source pointing at assets/<entry>). Media is stored, not
     * compressed again. Project Design rights.
     */
    public function resNetcanvas()
    {
        $pid = (int)$this->getProjectId();
        if (!$pid || !$this->isAuthenticated() || !$this->getUser()->hasDesignRights($pid)) {
            http_response_code(403);
            exit('Project Design rights are required.');
        }
        $this->resMigrate($pid);
        $current = $this->resJson($pid, 'protocol-current');
        $v = $current ? $this->resReadVersion((int)$current['doc']) : null;
        if (!$v) {
            http_response_code(404);
            exit('No protocol has been published.');
        }
        // API keys are left out unless the designer chose to include them
        // (?keys=1); each is replaced by a note. Objects, not arrays, so that
        // empty objects stay {} in the file.
        $withKeys = !empty($_GET['keys']);
        $protocol = json_decode($this->secOpenProtocol($pid, $v['protocol'], $withKeys ? 'all' : 'none'));
        $reg = $this->resJson($pid, 'nc-resources') ?: [];
        $zipPath = $this->createTempFile();
        $zip = new \ZipArchive();
        $zip->open($zipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE);
        $used = [];
        $temps = [];
        foreach (($protocol->assetManifest ?? []) as $id => $def) {
            $hash = $v['assets'][$id] ?? null;
            if (($def->type ?? '') === 'apikey' || !$hash || !isset($reg[$hash])) continue;
            $ext = preg_match('/\.[A-Za-z0-9]+$/', (string)($def->source ?? ''), $m) ? $m[0] : '';
            $stem = preg_replace('/\.{2,}/', '_', preg_replace('/[^A-Za-z0-9._-]/', '_', (string)$id));
            $entry = $stem . $ext;
            for ($i = 1; isset($used[$entry]); $i++) $entry = "$stem-$i$ext";
            $used[$entry] = true;
            [$path, $temp] = $this->resServePath($hash, $reg[$hash]);
            if (!$path) continue;
            $zip->addFile($path, "assets/$entry");
            $zip->setCompressionName("assets/$entry", preg_match('/^(video|audio|image\/(jpeg|png|gif|webp))/', $reg[$hash]['type']) ? \ZipArchive::CM_STORE : \ZipArchive::CM_DEFLATE);
            $def->source = $entry;
        }
        $zip->addFromString('protocol.json', json_encode($protocol, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        if (!empty($v['names'])) $zip->addFromString('redcap-names.json', json_encode($v['names']));
        $zip->close();
        $keyCount = count(array_filter((array)($protocol->assetManifest ?? []), fn($d) => is_object($d) && ($d->type ?? '') === 'apikey'));
        if ($withKeys && $keyCount) {
            \REDCap::logEvent('Network Canvas Architect: downloaded the protocol with its API keys', "$keyCount API key(s) in " . ($v['file'] ?? $v['name']) . '.netcanvas', null, null, null, $pid);
        }
        if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
        while (ob_get_level() > 0) ob_end_clean();
        $file = preg_replace('/[^A-Za-z0-9 _.()-]+/', '_', (string)($v['file'] ?? $v['name'])) . '.netcanvas';
        header('Content-Type: application/zip');
        header('Content-Disposition: attachment; filename="' . $file . '"');
        header('Content-Length: ' . filesize($zipPath));
        header('Cache-Control: no-store');
        readfile($zipPath);
        @unlink($zipPath);
        exit;
    }

    /* ----------------------------------------- Architect's actions */

    /** Which of these files REDCap does not have yet. */
    private function resMissing($pid, $hashes)
    {
        $reg = $this->resJson($pid, 'nc-resources') ?: [];
        return array_values(array_filter((array)$hashes, fn($h) => is_string($h) && !isset($reg[$h])));
    }

    /** Saves the working copy's {assetId: sha256}; every file must be stored already. */
    private function resSaveWorkingCopy($pid, $map)
    {
        if (!is_array($map)) throw new \Exception('Bad resources.');
        return $this->resLocked($pid, function () use ($pid, $map) {
            $missing = $this->resMissing($pid, array_values($map));
            if ($missing) throw new \Exception(count($missing) . ' resource file(s) have not been uploaded yet.');
            $before = $this->resJson($pid, 'architect-resources') ?: [];
            $this->resPut($pid, 'architect-resources', (object)$map);
            return $before == $map ? [] : $this->resCollect($pid);
        });
    }

    /** Publishes the working copy as a version document. */
    private function resPublish($pid, $user_id, $protocolJson, $names, $info)
    {
        return $this->resLocked($pid, function () use ($pid, $protocolJson, $names, $info) {
            $assets = $this->resJson($pid, 'architect-resources') ?: [];
            $protocol = json_decode($protocolJson, true) ?: [];
            $doc = $this->resWriteVersion($pid, [
                'name' => (string)($protocol['name'] ?? 'Protocol'),
                'file' => preg_replace('/\.netcanvas$/', '', $info['file']),
                'protocol' => $protocolJson,
                'names' => $names,
                'assets' => (object)$assets,
            ]);
            $this->resKeepVersion($pid, ['version' => $info['version'], 'doc' => $doc, 'auto' => $info['auto'], 'hashes' => array_values($assets), 'at' => $info['at']]);
            $this->resPut($pid, 'protocol-current', ['doc' => $doc, 'from' => (int)$this->getProjectSetting('protocol-file', $pid)]);
            $this->resCollect($pid);
            return $doc;
        });
    }
}
