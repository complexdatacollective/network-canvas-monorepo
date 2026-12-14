<?php
/**
 * The Network Canvas protocol editor inside REDCap (project menu, Project
 * Design rights), full-viewport in a frame (editor/). It saves through this
 * page's module object (jsmo.ajax), so REDCap supplies the trusted project
 * and user; ArchitectTrait.php does the rest.
 *
 * @var \NetworkCanvas\NetworkCanvasModule\NetworkCanvasModule $module
 */
$pid = $module->getProjectId();
if (!$pid || !$module->getUser()->hasDesignRights($pid)) {
    echo '<h4 style="margin-top:0">Network Canvas protocol editor</h4><div class="alert alert-danger">You need Project Design rights to edit the protocol.</div>';
    return;
}
$module->initializeJavascriptModuleObject();
$jsmo = $module->getJavascriptModuleObjectName();
$w = APP_PATH_WEBROOT;
$ctx = [
    'pid' => (int)$pid,
    // REDCap's project title, already decoded from HTML entities by REDCap.
    'title' => strip_tags(\REDCap::getProjectTitle()),
    'user' => (string)$module->getUser()->getUsername(),
    'csrf' => $module->getCSRFToken(),
    'urls' => [
        'home' => $w . "index.php?pid=$pid",
        'designer' => $w . "Design/online_designer.php?pid=$pid",
        'codebook' => $w . "Design/data_dictionary_codebook.php?pid=$pid",
        'enterDraft' => $w . "Design/draft_mode_enter.php?pid=$pid",
        'modifications' => $w . "Design/project_modifications.php?pid=$pid",
        'dictionaryUpload' => $w . "Design/data_dictionary_upload.php?pid=$pid",
        'userRights' => $w . "UserRights/index.php?pid=$pid",
        'setup' => $w . "ProjectSetup/index.php?pid=$pid",
        'dataEntry' => $w . "DataEntry/record_status_dashboard.php?pid=$pid",
        'netcanvas' => $module->getUrl('pages/resource.php') . '&netcanvas=1',
    ],
];
$ctxJson = json_encode($ctx, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
$src = json_encode($module->getUrl('editor/index.html'));
?>
<style>
  body.nc-arch-open { overflow: hidden !important; }
  #nc-arch { position: fixed; inset: 0; z-index: 2147483000; display: flex; flex-direction: column; background: #edf2f8; }
  #nc-arch-frame { flex: 1 1 auto; width: 100%; border: 0; }
</style>
<div id="nc-arch">
  <iframe id="nc-arch-frame" title="Network Canvas protocol editor"></iframe>
</div>
<script>
  (function () {
    var jsmo = <?= $jsmo ?>;
    document.body.classList.add('nc-arch-open');
    // Moved to the end of <body> so that no REDCap container clips it.
    var root = document.getElementById('nc-arch');
    document.body.appendChild(root);
    window.NC_ARCHITECT = {
      ctx: <?= $ctxJson ?>,
      ajax: function (action, payload) { return jsmo.ajax(action, payload || {}); },
    };
    document.getElementById('nc-arch-frame').src = <?= $src ?>;
  })();
</script>
