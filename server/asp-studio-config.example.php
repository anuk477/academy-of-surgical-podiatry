<?php
// Store as asp-studio-config.php one directory ABOVE the public web root.
return [
    'passwordHash' => '', // PHP password_hash() result for your client password.
    'dataDir' => __DIR__ . '/asp-studio-private', // Writable, outside public web root. Back up this folder.
    'origin' => 'https://academyofsurgicalpodiatry.co.uk',
    // The API key can reuse the existing private asp-newsletter-config.php apiKey setting.
];
