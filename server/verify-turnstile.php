<?php
// CLI diagnostic only; not included in the published website.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/php/lib/enquiries.php';
require __DIR__ . '/php/lib/turnstile.php';
$config = turnstile_config();
$context = stream_context_create([
    'http' => ['method' => 'POST', 'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
        'content' => http_build_query(['secret' => $config['secret'], 'response' => 'XXXX.DUMMY.TOKEN.XXXX']),
        'timeout' => 10, 'ignore_errors' => true, 'follow_location' => 0],
    'ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false],
]);
$raw = @file_get_contents('https://challenges.cloudflare.com/turnstile/v0/siteverify', false, $context);
$response = $raw !== false ? json_decode($raw, true) : null;
$codes = $response['error-codes'] ?? [];
$valid = ($response['success'] ?? null) === false && in_array('invalid-input-response', $codes, true) && !in_array('invalid-input-secret', $codes, true);
echo json_encode(['connected' => $raw !== false, 'validSecret' => $valid, 'dummyTokenRejected' => ($response['success'] ?? null) === false, 'codes' => $codes]) . PHP_EOL;
exit($valid ? 0 : 1);
