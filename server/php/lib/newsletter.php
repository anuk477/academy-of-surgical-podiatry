<?php
declare(strict_types=1);

const ASP_NEWSLETTER_CONSENT_TEXT = 'I would like optional Academy news and programme updates by email.';
const ASP_NEWSLETTER_SOURCE = 'https://academyofsurgicalpodiatry.co.uk/contact#interest';
const ASP_NEWSLETTER_FIELD_NAMES = ['full_name', 'consented_at', 'consent_source', 'consent_text'];

function newsletter_config(): array
{
    $path = getenv('ASP_NEWSLETTER_CONFIG') ?: dirname(__DIR__, 3) . '/asp-newsletter-config.php';
    $private = is_file($path) ? require $path : [];
    if (!is_array($private)) throw new RuntimeException('Invalid newsletter configuration.');
    $setting = static fn(string $env, string $key, mixed $default): mixed => getenv($env) !== false ? getenv($env) : ($private[$key] ?? $default);
    $fields = $setting('SENDGRID_NEWSLETTER_FIELDS', 'fields', []);
    if (is_string($fields)) $fields = json_decode($fields, true);
    $config = ['apiKey' => $setting('SENDGRID_API_KEY', 'apiKey', ''), 'listId' => $setting('SENDGRID_NEWSLETTER_LIST_ID', 'listId', ''), 'fields' => $fields];
    $config['welcomeEnabled'] = filter_var($setting('SENDGRID_WELCOME_ENABLED', 'welcomeEnabled', true), FILTER_VALIDATE_BOOLEAN);
    $config['welcomeDataDir'] = $setting('ASP_NEWSLETTER_DATA_DIR', 'welcomeDataDir', dirname(__DIR__, 3) . '/.asp-newsletter-data');
    if (!is_string($config['apiKey']) || $config['apiKey'] === '' || preg_match('/[\r\n]/', $config['apiKey'])
        || !is_string($config['listId']) || !preg_match('/^[a-f0-9-]{36}$/i', $config['listId']) || !is_array($fields)) {
        throw new RuntimeException('Newsletter is not configured.');
    }
    foreach (ASP_NEWSLETTER_FIELD_NAMES as $name) {
        if (!is_string($fields[$name] ?? null) || !preg_match('/^[a-zA-Z0-9_]{1,100}$/', $fields[$name])) throw new RuntimeException('Newsletter consent fields are not configured.');
    }
    return $config;
}

function newsletter_contact(array $data, array $fields): array
{
    $parts = preg_split('/\s+/u', $data['fullName'], 2);
    $short = static function(string $name): string { preg_match('/^.{0,50}/us', $name, $match); return $match[0]; };
    return [
        'email' => strtolower($data['email']),
        'first_name' => $short($parts[0]),
        'last_name' => $short($parts[1] ?? ''),
        'custom_fields' => [
            $fields['full_name'] => $data['fullName'],
            $fields['consented_at'] => $data['marketingConsentAt'],
            $fields['consent_source'] => ASP_NEWSLETTER_SOURCE,
            $fields['consent_text'] => ASP_NEWSLETTER_CONSENT_TEXT,
        ],
    ];
}

final class NewsletterProviderError extends RuntimeException
{
    public function __construct(public readonly int $providerStatus) { parent::__construct('Newsletter provider request failed.'); }
}

function newsletter_request(array $config, string $method, string $path, ?array $body = null, array $allowed = [200]): array
{
    $context = stream_context_create([
        'http' => ['method' => $method, 'header' => "Authorization: Bearer " . $config['apiKey'] . "\r\nContent-Type: application/json\r\nAccept: application/json\r\n",
            'content' => $body === null ? '' : json_encode($body, JSON_THROW_ON_ERROR), 'timeout' => 8, 'ignore_errors' => true, 'follow_location' => 0],
        'ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false],
    ]);
    $raw = @file_get_contents('https://api.sendgrid.com' . $path, false, $context, 0, 262144);
    preg_match('/^HTTP\/\S+ (\d{3})/', $http_response_header[0] ?? '', $match);
    $status = (int) ($match[1] ?? 0);
    if ($raw === false || !in_array($status, $allowed, true)) throw new NewsletterProviderError($raw === false ? 0 : $status);
    if ($raw === '') return ['status' => $status, 'data' => []];
    try { $result = json_decode($raw, true, 32, JSON_THROW_ON_ERROR); }
    catch (JsonException $error) { throw new NewsletterProviderError(0); }
    if (!is_array($result)) throw new NewsletterProviderError(0);
    return ['status' => $status, 'data' => $result];
}

function newsletter_import(array $config, array $data, string $reference): void
{
    $response = newsletter_request($config, 'PUT', '/v3/marketing/contacts', ['list_ids' => [$config['listId']], 'contacts' => [newsletter_contact($data, $config['fields'])]], [202]);
    $job = $response['data']['job_id'] ?? null;
    if (!is_string($job) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/', $job)) throw new RuntimeException('Missing newsletter import job.');
    error_log('ASP newsletter import queued; enquiry ' . $reference . '; job ' . $job);
}

function newsletter_welcome_record($handle, array $record): void
{
    $json = json_encode($record, JSON_THROW_ON_ERROR);
    rewind($handle);
    // Do not erase an existing send-attempt marker before its replacement is written.
    if (fwrite($handle, $json) !== strlen($json) || !ftruncate($handle, strlen($json)) || !fflush($handle)) throw new RuntimeException('Could not save welcome status.');
}

function newsletter_welcome_eligible(array $config, array $data, $handle, array &$record): bool
{
    // Retain an attempt marker before sending. An uncertain response must never auto-resend.
    if (in_array($record['status'] ?? '', ['accepted', 'sending', 'needs_review', 'existing', 'suppressed'], true)) return false;
    $email = strtolower($data['email']);
    if (empty($record['eligible'])) {
        // Check membership before the upsert, which is asynchronous and may be repeated.
        $lookup = newsletter_request($config, 'POST', '/v3/marketing/contacts/search/emails', ['emails' => [$email]], [200, 404]);
        if ($lookup['status'] === 200) {
            $contact = $lookup['data']['result'][$email]['contact'] ?? null;
            if (!is_array($contact) || !is_array($contact['list_ids'] ?? null)) throw new RuntimeException('Could not confirm previous list membership.');
            if (in_array($config['listId'], $contact['list_ids'], true)) {
                $record = ['status' => 'existing', 'updatedAt' => gmdate(DATE_ATOM)];
                newsletter_welcome_record($handle, $record);
                return false;
            }
        }
        $record['eligible'] = true;
        $record['status'] = 'pending';
        newsletter_welcome_record($handle, $record);
    }
    $suppression = newsletter_request($config, 'GET', '/v3/asm/suppressions/global/' . rawurlencode($email));
    if (strtolower($suppression['data']['recipient_email'] ?? '') === $email) {
        $record['status'] = 'suppressed';
        newsletter_welcome_record($handle, $record);
        return false;
    }
    return true;
}

function newsletter_welcome_payload(array $config, array $data, string $reference): array
{
    $identities = newsletter_request($config, 'GET', '/v3/verified_senders');
    $sender = null;
    foreach ($identities['data']['results'] ?? [] as $candidate) {
        if (($candidate['verified'] ?? false) === true && strtolower($candidate['from_email'] ?? '') === 'info@academyofsurgicalpodiatry.co.uk') { $sender = $candidate; break; }
    }
    if (!$sender || empty($sender['address'])) throw new RuntimeException('The verified Academy sender is unavailable.');
    $firstName = preg_split('/\s+/u', trim($data['fullName']), 2)[0];
    $greeting = $firstName === '' ? 'Hello,' : 'Hello ' . $firstName . ',';
    $address = implode("\n", array_filter([$sender['address'], $sender['address2'] ?? '', trim(($sender['city'] ?? '') . ' ' . ($sender['state'] ?? '') . ' ' . ($sender['zip'] ?? '')), $sender['country'] ?? '']));
    $escape = static fn(string $text): string => htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $html = strtr(file_get_contents(__DIR__ . '/welcome-template.html'), ['__greeting__' => $escape($greeting), '__senderAddress__' => nl2br($escape($address), false)]);
    $plain = "$greeting\n\nWelcome to the newsletter.\n\nThank you for signing up for news and programme updates from the Academy of Surgical Podiatry.\n\nThrough the Academy Brief, we will share educational opportunities, research and scientific developments, and news from our professional community.\n\nExplore the Academy: https://academyofsurgicalpodiatry.co.uk/\n\nYou can unsubscribe at any time using the link below.\n\nThe Academy team\nAcademy of Surgical Podiatry\n$address\n\nYou are receiving this email because you requested Academy news and programme updates.\nUnsubscribe: --ASP_WELCOME_UNSUBSCRIBE--\nPrivacy: https://academyofsurgicalpodiatry.co.uk/privacy";
    return [
        'personalizations' => [['to' => [['email' => strtolower($data['email']), 'name' => $data['fullName']]]]],
        'from' => ['email' => 'info@academyofsurgicalpodiatry.co.uk', 'name' => 'Academy of Surgical Podiatry'],
        'reply_to' => ['email' => 'info@academyofsurgicalpodiatry.co.uk'],
        'subject' => 'Welcome to the newsletter',
        'content' => [['type' => 'text/plain', 'value' => $plain], ['type' => 'text/html', 'value' => $html]],
        'categories' => ['newsletter-welcome'],
        'custom_args' => ['asp_welcome_reference' => $reference],
        'tracking_settings' => ['open_tracking' => ['enable' => true], 'click_tracking' => ['enable' => true, 'enable_text' => true], 'subscription_tracking' => ['enable' => true, 'substitution_tag' => '--ASP_WELCOME_UNSUBSCRIBE--']],
        'mail_settings' => ['bypass_list_management' => ['enable' => false]],
    ];
}

function newsletter_import_and_welcome(array $config, array $data, string $reference, string &$welcome): void
{
    $handle = null;
    try {
        $dir = $config['welcomeDataDir'];
        if (!is_string($dir) || $dir === '' || (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir))) throw new RuntimeException('Private welcome storage unavailable.');
        // Names and email addresses are not written into the ledger or logs.
        $path = $dir . '/' . hash('sha256', $config['listId'] . ':' . strtolower($data['email'])) . '.json';
        $handle = fopen($path, 'c+');
        if (!$handle || !flock($handle, LOCK_EX)) throw new RuntimeException('Could not lock welcome record.');
        @chmod($path, 0600);
        $raw = stream_get_contents($handle);
        $record = $raw === '' ? [] : json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
        if (!is_array($record)) throw new RuntimeException('Invalid welcome record.');
        $eligible = newsletter_welcome_eligible($config, $data, $handle, $record);
        $welcome = $eligible ? 'pending' : ($record['status'] ?? 'skipped');
    } catch (Throwable $failure) {
        $eligible = false;
        $welcome = 'failed';
        error_log('ASP newsletter welcome needs follow-up; enquiry ' . $reference);
    }
    try {
        newsletter_import($config, $data, $reference);
        if (!$eligible) return;
        try {
            $payload = newsletter_welcome_payload($config, $data, $reference);
            $record['status'] = 'sending';
            $record['reference'] = $reference;
            $record['updatedAt'] = gmdate(DATE_ATOM);
            newsletter_welcome_record($handle, $record);
            newsletter_request($config, 'POST', '/v3/mail/send', $payload, [202]);
            $record['status'] = 'accepted';
            newsletter_welcome_record($handle, $record);
            $welcome = 'accepted';
            error_log('ASP newsletter welcome accepted; enquiry ' . $reference);
        } catch (Throwable $failure) {
            $uncertain = in_array($record['status'] ?? '', ['sending', 'accepted'], true) && !($failure instanceof NewsletterProviderError && $failure->providerStatus >= 400 && $failure->providerStatus < 500);
            $record['status'] = $uncertain ? 'needs_review' : 'failed';
            $record['updatedAt'] = gmdate(DATE_ATOM);
            try { newsletter_welcome_record($handle, $record); } catch (Throwable $storageFailure) { /* Existing attempt marker prevents automatic repeats. */ }
            $welcome = $record['status'];
            error_log('ASP newsletter welcome needs follow-up; enquiry ' . $reference);
        }
    } finally {
        if (is_resource($handle)) { flock($handle, LOCK_UN); fclose($handle); }
    }
}

function subscribe_newsletter(array $data, string $reference, ?string &$welcome = null): string
{
    $welcome = 'not_requested';
    // An unchecked box must cause no SendGrid request and must not alter an existing subscription.
    if (($data['marketingConsent'] ?? false) !== true) return 'not_requested';
    try {
        $config = newsletter_config();
        if ($config['welcomeEnabled']) newsletter_import_and_welcome($config, $data, $reference, $welcome);
        else { newsletter_import($config, $data, $reference); $welcome = 'disabled'; }
        // A 202 queues the contact upsert; the welcome acknowledges their signup request.
        return 'pending';
    } catch (Throwable $failure) {
        $welcome = 'not_sent';
        // Consent, date and reference remain in the enquiry email for staff follow-up.
        error_log('ASP newsletter signup needs follow-up; enquiry ' . $reference);
        return 'failed';
    }
}
