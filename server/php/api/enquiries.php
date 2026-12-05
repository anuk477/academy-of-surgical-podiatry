<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
ini_set('display_errors', '0');
require_once (is_dir(__DIR__ . '/_lib') ? __DIR__ . '/_lib' : dirname(__DIR__) . '/lib') . '/enquiries.php';
require_once (is_dir(__DIR__ . '/_lib') ? __DIR__ . '/_lib' : dirname(__DIR__) . '/lib') . '/turnstile.php';
require_once (is_dir(__DIR__ . '/_lib') ? __DIR__ . '/_lib' : dirname(__DIR__) . '/lib') . '/newsletter.php';

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        throw new EnquiryError(405, 'Use the enquiry form to send a message.');
    }
    $origins = [
        'https://academyofsurgicalpodiatry.co.uk', 'https://www.academyofsurgicalpodiatry.co.uk',
        'https://academyofsurgicalpodiatry.com', 'https://www.academyofsurgicalpodiatry.com',
    ];
    if (PHP_SAPI === 'cli-server') {
        array_push($origins, 'http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost:4173');
        if (preg_match('/^(127\.0\.0\.1|localhost):[0-9]+$/', $_SERVER['HTTP_HOST'] ?? '')) $origins[] = 'http://' . $_SERVER['HTTP_HOST'];
    }
    if (!in_array($_SERVER['HTTP_ORIGIN'] ?? '', $origins, true)) throw new EnquiryError(403, 'Please send your enquiry from the Academy website.');
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') throw new EnquiryError(415, 'Please use the enquiry form.');
    if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 16384) throw new EnquiryError(413, 'Your message is too long. Please shorten it and try again.');
    $raw = file_get_contents('php://input', false, null, 0, 16385);
    if ($raw === false || strlen($raw) > 16384) throw new EnquiryError(413, 'Your message is too long. Please shorten it and try again.');
    try { $input = json_decode($raw, true, 32, JSON_THROW_ON_ERROR); }
    catch (JsonException $error) { throw new EnquiryError(400, 'We could not read your enquiry. Please try again.'); }
    if (!is_array($input) || array_is_list($input)) throw new EnquiryError(400, 'Please use the enquiry form.');
    $data = validate_enquiry($input);
    enforce_enquiry_rate_limit($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    verify_enquiry_turnstile($input, $_SERVER['REMOTE_ADDR'] ?? '');
    $reference = strtoupper(bin2hex(random_bytes(6)));
    if ($data['marketingConsent']) $data['marketingConsentAt'] = gmdate('Y-m-d\TH:i:s\Z');
    send_enquiry($data, $reference);
    $newsletter = subscribe_newsletter($data, $reference, $welcome);
    respond(200, ['ok' => true, 'reference' => $reference, 'newsletter' => $newsletter, 'welcome' => $welcome]);
} catch (EnquiryError $error) {
    if ($error->status === 429) header('Retry-After: 600');
    respond($error->status, ['ok' => false, 'message' => $error->getMessage(), 'fields' => $error->fields]);
} catch (Throwable $error) {
    // Do not put message contents, SMTP credentials or provider responses in public errors/logs.
    error_log('ASP enquiry delivery failed; check the server mail configuration.');
    respond(503, ['ok' => false, 'message' => 'We could not send your enquiry. Please try again later, or email info@academyofsurgicalpodiatry.co.uk.']);
}
