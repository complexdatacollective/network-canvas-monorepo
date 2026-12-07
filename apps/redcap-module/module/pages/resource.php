<?php
/**
 * A protocol resource by signed address (no sign-in: survey participants use
 * it), or, for a signed-in user with Project Design rights, the published
 * protocol as a .netcanvas file (?netcanvas=1). See ResourceTrait.php.
 *
 * @var \NetworkCanvas\NetworkCanvasModule\NetworkCanvasModule $module
 */
if (isset($_GET['netcanvas']) && !defined('NOAUTH')) {
    $module->resNetcanvas();
}
$module->resServe();
