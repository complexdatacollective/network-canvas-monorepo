<?php
namespace NetworkCanvas\NetworkCanvasModule;

/**
 * Prototype: API keys in a protocol (assetManifest entries of type "apikey",
 * such as a Mapbox token for Geospatial stages) are encrypted wherever the
 * module stores a protocol: the working copy (architect-protocol), each
 * version document, and an uploaded protocol file (protocol-file).
 *
 *   value at rest   nc-secret:v1:<base64url(nonce | ciphertext)>
 *   algorithm       XChaCha20-Poly1305 (libsodium AEAD), additional data
 *                   "nc-api-key|v1|<pid>", so a value cannot be moved to
 *                   another project or changed without failing to decrypt
 *   key (v1)        HKDF-SHA256 of REDCap's $salt (database.php, on the web
 *                   server's disk, never in the database), info
 *                   "nc-api-key|v1|pid:<pid>": one key per project
 *
 * Rotation: a new key version is a new case in secKey() and a higher
 * $SEC_VERSION. secMigrate() runs again for every project (nc-secrets
 * records the version that it last ran with) and re-encrypts every value
 * with the current version; values of older versions stay readable until
 * then.
 *
 * Decrypted values leave the server only to Architect (Project Design
 * rights, every key), the interview (the keys that a stage uses, such as
 * a Geospatial stage's map token), and a .netcanvas download for which the
 * designer chose to include the keys. The export page and a download
 * without keys receive $SEC_WITHHELD in place of each key (the protocol
 * schema refuses an empty key).
 */
trait SecretTrait
{
    private static $SEC_VERSION = 1;
    private static $SEC_WITHHELD = 'The API key was left out of this file. Enter the key again.';
    private static $SEC_UNREADABLE = 'This API key could not be decrypted on this server. Enter the key again.';

    /* ---------------------------------------------------------- values */

    private function secKey($pid, $version)
    {
        switch ((int)$version) {
            case 1:
                $secret = (string)($GLOBALS['salt'] ?? '');
                if (strlen($secret) < 8) throw new \Exception('REDCap\'s $salt (database.php) is missing or too short, so API keys cannot be encrypted.');
                return hash_hkdf('sha256', $secret, SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_KEYBYTES, 'nc-api-key|v1|pid:' . (int)$pid, 'network-canvas-redcap');
        }
        throw new \Exception("Unknown API key encryption version $version.");
    }

    private function secIsSealed($value)
    {
        return is_string($value) && preg_match('/^nc-secret:v\d+:/', $value) === 1;
    }

    private function secVersionOf($value)
    {
        return preg_match('/^nc-secret:v(\d+):/', (string)$value, $m) ? (int)$m[1] : 0;
    }

    private function secSeal($pid, $plain)
    {
        $v = self::$SEC_VERSION;
        $nonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
        $ct = sodium_crypto_aead_xchacha20poly1305_ietf_encrypt((string)$plain, "nc-api-key|v$v|" . (int)$pid, $nonce, $this->secKey($pid, $v));
        return "nc-secret:v$v:" . sodium_bin2base64($nonce . $ct, SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING);
    }

    /** The plain value; a value that is not encrypted is returned as it is; null when it cannot be decrypted. */
    private function secOpen($pid, $value)
    {
        if (!$this->secIsSealed($value)) return $value;
        $v = $this->secVersionOf($value);
        try {
            $raw = sodium_base642bin(substr($value, strlen("nc-secret:v$v:")), SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING);
            $n = SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES;
            if (strlen($raw) <= $n) return null;
            $plain = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt(substr($raw, $n), "nc-api-key|v$v|" . (int)$pid, substr($raw, 0, $n), $this->secKey($pid, $v));
            return $plain === false ? null : $plain;
        } catch (\Throwable $e) {
            return null;
        }
    }

    /* ------------------------------------------------------- protocols */

    /**
     * Applies $fn($assetId, $value) to each API key of a protocol (JSON
     * text). The text is decoded into objects, not arrays, so that empty
     * objects stay {} when it is encoded again; text without API keys, or
     * whose keys do not change, is returned unchanged.
     *
     * @return array{0: string, 1: int} the protocol, and how many values changed
     */
    private function secMapKeys($json, callable $fn)
    {
        if (!is_string($json) || strpos($json, '"apikey"') === false) return [$json, 0];
        $p = json_decode($json);
        if (!is_object($p) || !isset($p->assetManifest) || !is_object($p->assetManifest)) return [$json, 0];
        $changed = 0;
        foreach ($p->assetManifest as $id => $def) {
            if (!is_object($def) || ($def->type ?? '') !== 'apikey' || !isset($def->value) || !is_string($def->value) || $def->value === '') continue;
            $next = $fn((string)$id, $def->value);
            if ($next !== $def->value) {
                $def->value = $next;
                $changed++;
            }
        }
        if (!$changed) return [$json, 0];
        return [json_encode($p, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION), $changed];
    }

    /**
     * Encrypts every API key that is not yet encrypted with the current key
     * version. A key whose value is the same as in $previous (the stored
     * protocol that this one replaces) keeps its stored ciphertext.
     */
    private function secSealProtocol($pid, $json, $previous = null)
    {
        $before = [];
        if (is_string($previous)) {
            $this->secMapKeys($previous, function ($id, $value) use (&$before) {
                $before[$id] = $value;
                return $value;
            });
        }
        return $this->secMapKeys($json, function ($id, $value) use ($pid, $before) {
            if ($this->secIsSealed($value)) {
                if ($this->secVersionOf($value) === self::$SEC_VERSION) return $value;
                $plain = $this->secOpen($pid, $value);
                return $plain === null ? $value : $this->secSeal($pid, $plain);
            }
            if ($value === self::$SEC_WITHHELD || $value === self::$SEC_UNREADABLE) return $value;
            $old = $before[$id] ?? null;
            if ($old !== null && $this->secVersionOf($old) === self::$SEC_VERSION && $this->secOpen($pid, $old) === $value) return $old;
            return $this->secSeal($pid, $value);
        })[0];
    }

    /** Stage ids → the API keys that stages use (a Geospatial stage's map token). */
    private function secKeysInUse($json)
    {
        $p = json_decode((string)$json, true);
        $used = [];
        foreach (($p['stages'] ?? []) as $stage) {
            $id = $stage['mapOptions']['tokenAssetId'] ?? null;
            if (is_string($id)) $used[$id] = true;
        }
        return $used;
    }

    /**
     * The protocol as one reader may receive it.
     *   all    every key decrypted (Architect: Project Design rights)
     *   stages the keys that a stage uses decrypted, the others withheld (interviews)
     *   none   every key withheld (the export page; a download without keys)
     */
    private function secOpenProtocol($pid, $json, $which)
    {
        $used = $which === 'stages' ? $this->secKeysInUse($json) : [];
        return $this->secMapKeys($json, function ($id, $value) use ($pid, $which, $used) {
            if ($which === 'none' || ($which === 'stages' && !isset($used[$id]))) return self::$SEC_WITHHELD;
            $plain = $this->secOpen($pid, $value);
            return $plain === null ? self::$SEC_UNREADABLE : $plain;
        })[0];
    }

    /** True when a protocol has an API key that is not encrypted with the current key version. */
    private function secNeedsSeal($json)
    {
        $needs = false;
        $this->secMapKeys($json, function ($id, $value) use (&$needs) {
            if ($value !== self::$SEC_WITHHELD && $value !== self::$SEC_UNREADABLE && $this->secVersionOf($value) !== self::$SEC_VERSION) $needs = true;
            return $value;
        });
        return $needs;
    }

    /* ------------------------------------------------------- migration */

    /**
     * Encrypts the API keys that a project stored before this change (or
     * with an older key version): the working copy, every kept version
     * document, and the uploaded protocol file. Version documents and the
     * uploaded file are written again as new REDCap files, and the old ones
     * are marked deleted (REDCap's cron job removes them). A version keeps
     * the protocol id that interviews already use. Cheap when there is
     * nothing to do: nc-secrets records the key version and the uploaded
     * file that were last checked.
     */
    private function secMigrate($pid)
    {
        $fileDoc = (int)$this->getProjectSetting('protocol-file', $pid);
        $state = $this->resJson($pid, 'nc-secrets') ?: [];
        if ((int)($state['v'] ?? 0) === self::$SEC_VERSION && (int)($state['file'] ?? 0) === $fileDoc) return;
        $lock = "nc-architect-$pid"; // the working copy's lock (archLocked), then the resources' lock
        $got = $this->query('select get_lock(?, 20) as l', [$lock])->fetch_assoc()['l'] ?? 0;
        if ((int)$got !== 1) return; // tried again on the next request
        try {
            $this->resLocked($pid, function () use ($pid) {
                $done = ['working copy' => 0, 'versions' => 0, 'file' => 0];
                // 1. The working copy.
                $wc = $this->getProjectSetting('architect-protocol', $pid);
                if (is_string($wc) && $wc !== '' && $this->secNeedsSeal($wc)) {
                    $this->setProjectSetting('architect-protocol', $this->secSealProtocol($pid, $wc), $pid);
                    $done['working copy'] = 1;
                }
                // 2. Kept versions.
                $versions = $this->resJson($pid, 'nc-versions') ?: [];
                $current = $this->resJson($pid, 'protocol-current');
                $published = $this->resJson($pid, 'architect-published');
                $sealed = [];
                foreach ($versions as $i => $entry) {
                    $old = (int)$entry['doc'];
                    $v = $this->resReadVersion($old);
                    if (!$v || !$this->secNeedsSeal($v['protocol'] ?? '')) continue;
                    // The id that interviews already use for this version.
                    $v['id'] = $v['id'] ?? "redcap:$pid:$old";
                    $new = $this->resWriteVersion($pid, $v); // encrypts the keys
                    $versions[$i]['doc'] = $new;
                    if ($current && (int)$current['doc'] === $old) $current['doc'] = $new;
                    if ($published && (int)($published['versionDoc'] ?? 0) === $old) $published['versionDoc'] = $new;
                    $sealed[] = $old;
                    $done['versions']++;
                }
                if ($done['versions']) {
                    $this->resPut($pid, 'nc-versions', $versions);
                    if ($current) $this->resPut($pid, 'protocol-current', $current);
                    if ($published) $this->resPut($pid, 'architect-published', $published);
                    foreach ($sealed as $old) $this->resDeleteFile($pid, $old);
                }
                // 3. The uploaded protocol file (.netcanvas).
                $fileDoc = (int)$this->getProjectSetting('protocol-file', $pid);
                if ($fileDoc) {
                    $new = $this->secSealNetcanvasDoc($pid, $fileDoc);
                    if ($new) {
                        $this->setProjectSetting('protocol-file', (string)$new, $pid);
                        $current = $this->resJson($pid, 'protocol-current');
                        if ($current && (int)($current['from'] ?? 0) === $fileDoc) $this->resPut($pid, 'protocol-current', ['from' => $new] + $current);
                        $versions = $this->resJson($pid, 'nc-versions') ?: [];
                        foreach ($versions as &$e) if ((int)($e['from'] ?? 0) === $fileDoc) $e['from'] = $new;
                        unset($e);
                        $this->resPut($pid, 'nc-versions', $versions);
                        $published = $this->resJson($pid, 'architect-published');
                        if ($published && (int)($published['docId'] ?? 0) === $fileDoc) {
                            $published['docId'] = $new;
                            $this->resPut($pid, 'architect-published', $published);
                        }
                        $this->resDeleteFile($pid, $fileDoc);
                        $fileDoc = $new;
                        $done['file'] = 1;
                    }
                }
                $this->resPut($pid, 'nc-secrets', ['v' => self::$SEC_VERSION, 'file' => $fileDoc, 'at' => date('Y-m-d H:i:s')]);
                if (array_sum($done)) $this->log('nc-api-keys-encrypted', ['working_copy' => $done['working copy'], 'versions' => $done['versions'], 'protocol_file' => $done['file'], 'key_version' => self::$SEC_VERSION]);
            });
        } finally {
            $this->query('select release_lock(?)', [$lock]);
        }
    }

    /** Encrypts the API keys in a .netcanvas file in place; false when there was nothing to encrypt. */
    private function secSealNetcanvasFile($pid, $path)
    {
        $zip = new \ZipArchive();
        if ($zip->open($path) !== true) return false;
        $json = $zip->getFromName('protocol.json');
        if (!is_string($json) || !$this->secNeedsSeal($json)) {
            $zip->close();
            return false;
        }
        $zip->addFromString('protocol.json', $this->secSealProtocol($pid, $json));
        return $zip->close();
    }

    /** A .netcanvas edoc with plain API keys → a new edoc with the keys encrypted (or null if nothing to do). */
    private function secSealNetcanvasDoc($pid, $docId)
    {
        [$path] = $this->resLocalCopy($docId);
        $copy = $this->createTempFile();
        copy($path, $copy);
        if (!$this->secSealNetcanvasFile($pid, $copy)) return null;
        [, $name] = \REDCap::getFile($docId) ?: [null, 'protocol.netcanvas'];
        $new = \REDCap::storeFile($copy, $pid, (string)$name);
        if (!$new) throw new \Exception('REDCap could not store the protocol file with its API keys encrypted.');
        return (int)$new;
    }
}
