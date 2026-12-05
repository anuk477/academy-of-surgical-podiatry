<?php
// Optional SMTP configuration. Copy outside the published document root as
// asp-mail-config.php, or point ASP_MAIL_CONFIG at a private absolute path.
// No configuration file is needed for the native IONOS Linux Web Hosting mail transport.
return [
    'transport' => 'smtp',
    'host' => 'smtp.ionos.co.uk',
    'port' => 465,
    'encryption' => 'ssl',
    'username' => 'info@academyofsurgicalpodiatry.co.uk',
    'password' => '', // Enter only in your private server configuration, never in the browser code.
];
