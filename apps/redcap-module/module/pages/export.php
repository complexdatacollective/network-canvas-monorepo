<?php
/**
 * Network Canvas export page (project menu). Drawn by app/export.js, which
 * runs @codaco/network-exporters (the exporter Interviewer and Fresco use) on
 * the records this user may export. This file only supplies the context;
 * the ajax actions apply REDCap's export rights (ExportTrait.php).
 *
 * @var \NetworkCanvas\NetworkCanvasModule\NetworkCanvasModule $module
 */
$pid = $module->getProjectId();
echo '<h4 style="margin-top:0"><i class="fas fa-file-export"></i> Network Canvas export</h4>';
$user = $module->getUser();
$ctx = $module->exportContext($pid, $user->getUsername());
if (!$ctx['canExport']) {
    echo '<div class="alert alert-danger">You need export rights on the interview instrument to use this page.</div>';
    return;
}
$module->initializeJavascriptModuleObject();
$jsmo = $module->getJavascriptModuleObjectName();
$json = json_encode($ctx, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
$script = htmlspecialchars($module->getUrl('app/export.js'), ENT_QUOTES);
?>
<div id="nc-export" style="max-width:1100px"><p>Loading…</p></div>
<script>
  window.NC_EXPORT = {
    ctx: <?= $json ?>,
    ajax: function (action, payload) { return <?= $jsmo ?>.ajax(action, payload); },
  };
</script>
<script type="module" src="<?= $script ?>"></script>
