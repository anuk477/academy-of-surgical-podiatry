<?php
// Store privately as asp-newsletter-config.php one directory ABOVE the public web root.
return [
    'apiKey' => '', // Needs Marketing, Mail Send, verified sender and global suppression read permissions.
    'welcomeEnabled' => true,
    'welcomeDataDir' => __DIR__ . '/asp-newsletter-private', // Writable and outside the public web root.
    'listId' => '109f891b-8679-4ca7-b080-2d9cf826bdb1',
    'fields' => [
        'full_name' => 'e4_T',
        'consented_at' => 'w1_T',
        'consent_source' => 'w2_T',
        'consent_text' => 'w3_T',
    ],
];
