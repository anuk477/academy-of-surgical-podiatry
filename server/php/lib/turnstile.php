<?php
declare(strict_types=1);

function turnstile_config(): array
{
    $path = getenv('ASP_TURNSTILE_CONFIG') ?: dirname(__DIR__, 3) . '/asp-turnstile-config.php';
    $private = is_file($path) ? require $path : [];
    if (!is_array($private)) throw new EnquiryError(503, 'Security verification is temporarily unavailable. Please try again later.');
    $secret = getenv('TURNSTILE_SECRET') !== false ? getenv('TURNSTILE_SECRET') : ($private['secret'] ?? '');
    $defaultHosts = 'academyofsurgicalpodiatry.co.uk,www.academyofsurgicalpodiatry.co.uk,academyofsurgicalpodiatry.com,www.academyofsurgicalpodiatry.com';
    if (PHP_SAPI === 'cli-server') $defaultHosts = 'localhost,127.0.0.1';
    $hosts = getenv('TURNSTILE_HOSTNAMES') !== false ? getenv('TURNSTILE_HOSTNAMES') : ($private['hostnames'] ?? $defaultHosts);
    $hosts = array_values(array_filter(array_map('trim', explode(',', $hosts))));
    if (!in_array(PHP_SAPI, ['cli', 'cli-server'], true)) $hosts = array_values(array_diff($hosts, ['localhost', '127.0.0.1', '::1']));
    // Published deployments must never accept Cloudflare's public dummy secrets.
    if ($secret === '' || !$hosts || preg_match('/^[123]x0{10,}/', $secret)) {
        throw new EnquiryError(503, 'Security verification is temporarily unavailable. Please try again later.');
    }
    return ['secret' => $secret, 'hostnames' => $hosts];
}

function check_turnstile_result(mixed $result, array $expectedHostnames): void
{
    if (!is_array($result) || ($result['success'] ?? null) !== true || ($result['action'] ?? '') !== 'enquiry'
        || !in_array($result['hostname'] ?? '', $expectedHostnames, true)) {
        throw new EnquiryError(403, 'Security verification failed or expired. Please verify again and retry.');
    }
}

function verify_enquiry_turnstile(array $input, string $ip): void
{
    $token = $input['cf-turnstile-response'] ?? null;
    if (!is_string($token) || trim($token) === '' || strlen($token) > 2048) {
        throw new EnquiryError(403, 'Please complete the security verification before sending your enquiry.');
    }
    $config = turnstile_config();
    $body = http_build_query(['secret' => $config['secret'], 'response' => $token, 'remoteip' => $ip]);
    // Fixed HTTPS destination: credentials and tokens are never accepted in a URL or sent to an input-supplied endpoint.
    $context = stream_context_create([
        'http' => ['method' => 'POST', 'header' => "Content-Type: application/x-www-form-urlencoded\r\nAccept: application/json\r\n",
            'content' => $body, 'timeout' => 10, 'ignore_errors' => true, 'follow_location' => 0],
        'ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false],
    ]);
    $raw = @file_get_contents('https://challenges.cloudflare.com/turnstile/v0/siteverify', false, $context, 0, 16384);
    if ($raw === false || !preg_match('/^HTTP\/\S+ 200\b/', $http_response_header[0] ?? '')) {
        throw new EnquiryError(503, 'Security verification is temporarily unavailable. Please try again later.');
    }
    try { $result = json_decode($raw, true, 32, JSON_THROW_ON_ERROR); }
    catch (JsonException $error) { throw new EnquiryError(503, 'Security verification is temporarily unavailable. Please try again later.'); }
    check_turnstile_result($result, $config['hostnames']);
}
