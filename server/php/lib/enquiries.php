<?php
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/vendor/phpmailer/Exception.php';
require_once __DIR__ . '/vendor/phpmailer/PHPMailer.php';
require_once __DIR__ . '/vendor/phpmailer/SMTP.php';

const ASP_ENQUIRY_ADDRESS = 'info@academyofsurgicalpodiatry.co.uk';
const ASP_INTERESTS = [
    'membership' => 'Membership', 'education' => 'Education',
    'research' => 'Research', 'faculty' => 'Faculty', 'general' => 'General enquiry',
];

final class EnquiryError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message, public readonly array $fields = [])
    {
        parent::__construct($message);
    }
}

function enquiry_text(array $data, string $key, int $maximum, bool $required = true, bool $multiline = false): string
{
    $value = $data[$key] ?? '';
    if (!is_string($value) || preg_match('//u', $value) !== 1) {
        throw new EnquiryError(422, 'Please check the highlighted details.', [$key => 'Enter valid text.']);
    }
    $value = trim($value);
    $length = preg_match_all('/./us', $value);
    $controls = $multiline ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/' : '/[\x00-\x1F\x7F]/';
    if (($required && $value === '') || $length > $maximum || preg_match($controls, $value)) {
        throw new EnquiryError(422, 'Please check the highlighted details.', [$key => $required && $value === '' ? 'This field is required.' : "Use no more than $maximum characters and remove unsupported characters."]);
    }
    return $value;
}

function validate_enquiry(array $input): array
{
    if (isset($input['website']) && (!is_string($input['website']) || trim($input['website']) !== '')) {
        throw new EnquiryError(422, 'We could not accept this enquiry. Please try again.');
    }
    $data = [
        'fullName' => enquiry_text($input, 'fullName', 100),
        'email' => enquiry_text($input, 'email', 160),
        'profession' => enquiry_text($input, 'profession', 160),
        'interest' => enquiry_text($input, 'interest', 20),
        'message' => enquiry_text($input, 'message', 3000, false, true),
    ];
    if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        throw new EnquiryError(422, 'Please check your email address.', ['email' => 'Enter a valid email address.']);
    }
    if (!array_key_exists($data['interest'], ASP_INTERESTS)) {
        throw new EnquiryError(422, 'Please choose an area of interest.', ['interest' => 'Choose one of the listed interests.']);
    }
    $consent = $input['marketingConsent'] ?? false;
    if (!is_bool($consent)) {
        throw new EnquiryError(422, 'Please check your optional updates choice.');
    }
    $data['marketingConsent'] = $consent;
    return $data;
}

function enquiry_mail_config(): array
{
    // Optional credentials belong outside the deployed website's document root.
    $path = getenv('ASP_MAIL_CONFIG') ?: dirname(__DIR__, 3) . '/asp-mail-config.php';
    $private = is_file($path) ? require $path : [];
    if (!is_array($private)) throw new RuntimeException('Invalid private mail configuration.');
    $setting = static fn(string $env, string $key, mixed $default): mixed => getenv($env) !== false ? getenv($env) : ($private[$key] ?? $default);
    return [
        'transport' => $setting('ASP_MAIL_TRANSPORT', 'transport', 'mail'),
        'host' => $setting('ASP_SMTP_HOST', 'host', 'smtp.ionos.co.uk'),
        'port' => (int) $setting('ASP_SMTP_PORT', 'port', 465),
        'username' => $setting('ASP_SMTP_USERNAME', 'username', ASP_ENQUIRY_ADDRESS),
        'password' => $setting('ASP_SMTP_PASSWORD', 'password', ''),
        'encryption' => $setting('ASP_SMTP_ENCRYPTION', 'encryption', 'ssl'),
        'caFile' => $setting('ASP_SMTP_CA_FILE', 'caFile', ''),
    ];
}

function send_enquiry(array $data, string $reference): void
{
    $config = enquiry_mail_config();
    $mail = new PHPMailer(true);
    $mail->CharSet = 'UTF-8';
    $mail->Encoding = 'quoted-printable';
    $mail->Timeout = 15;
    $mail->Timelimit = 25;
    $mail->SMTPDebug = 0;
    $mail->XMailer = '';
    $mail->setFrom(ASP_ENQUIRY_ADDRESS, 'Academy of Surgical Podiatry');
    $mail->Sender = ASP_ENQUIRY_ADDRESS;
    $mail->addAddress(ASP_ENQUIRY_ADDRESS);
    $mail->addReplyTo($data['email'], $data['fullName']);
    $mail->Subject = 'Academy expression of interest: ' . ASP_INTERESTS[$data['interest']];
    $mail->Body = implode("\n", [
        'New enquiry from the Academy website', '',
        'Reference: ' . $reference,
        'Full name: ' . $data['fullName'],
        'Email address: ' . $data['email'],
        'Profession or role: ' . $data['profession'],
        'Area of interest: ' . ASP_INTERESTS[$data['interest']], '',
        'Message:', $data['message'] !== '' ? $data['message'] : '(No additional message)', '',
        'Optional Academy news and programme updates by email: ' . ($data['marketingConsent'] ? 'Yes, explicitly requested.' : 'No, not opted in.'),
    ]);
    if ($data['marketingConsent']) {
        $mail->Body .= "\nConsent recorded at (UTC): " . ($data['marketingConsentAt'] ?? gmdate('Y-m-d\TH:i:s\Z'))
            . "\nConsent wording: I would like optional Academy news and programme updates by email."
            . "\nConsent source: https://academyofsurgicalpodiatry.co.uk/contact#interest";
    }

    if ($config['transport'] === 'smtp') {
        if ($config['password'] === '' || !in_array($config['encryption'], ['ssl', 'tls'], true) || $config['port'] < 1 || $config['port'] > 65535) {
            throw new RuntimeException('SMTP is not configured.');
        }
        $mail->isSMTP();
        $mail->Host = $config['host'];
        $mail->Port = $config['port'];
        $mail->SMTPAuth = true;
        $mail->Username = $config['username'];
        $mail->Password = $config['password'];
        $mail->SMTPSecure = $config['encryption'];
        $mail->SMTPOptions = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false]];
        if ($config['caFile'] !== '') $mail->SMTPOptions['ssl']['cafile'] = $config['caFile'];
    } elseif ($config['transport'] === 'mail' && PHP_OS_FAMILY !== 'Windows') {
        // IONOS Linux Web Hosting provides the server-side mail transport.
        $mail->isMail();
    } else {
        throw new RuntimeException('A server mail transport is required.');
    }
    if (!$mail->send()) throw new RuntimeException('Mail was not accepted.');
}

function enforce_enquiry_rate_limit(string $ip): void
{
    $directory = getenv('ASP_RATE_LIMIT_DIR') ?: sys_get_temp_dir() . '/asp-enquiries-' . substr(hash('sha256', __DIR__), 0, 16);
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) throw new RuntimeException('Rate limit storage unavailable.');
    $handle = fopen($directory . '/limits.json', 'c+');
    if (!$handle || !flock($handle, LOCK_EX)) throw new RuntimeException('Rate limit lock unavailable.');
    @chmod($directory . '/limits.json', 0600);
    try {
        $state = json_decode(stream_get_contents($handle), true) ?: [];
        $state['salt'] ??= bin2hex(random_bytes(32));
        $now = time();
        $key = hash_hmac('sha256', $ip, $state['salt']);
        $global = array_values(array_filter($state['global'] ?? [], static fn($stamp) => is_int($stamp) && $stamp > $now - 3600));
        $clients = array_filter($state['clients'] ?? [], static fn($item) => is_array($item) && ($item['until'] ?? 0) > $now);
        $client = $clients[$key] ?? ['count' => 0, 'until' => $now + 600];
        if ($client['count'] >= 5 || count($global) >= 100) throw new EnquiryError(429, 'Too many enquiries. Please wait a few minutes before trying again.');
        $client['count']++;
        $clients[$key] = $client;
        $global[] = $now;
        rewind($handle);
        if (!ftruncate($handle, 0) || fwrite($handle, json_encode(['salt' => $state['salt'], 'global' => $global, 'clients' => $clients])) === false) throw new RuntimeException('Rate limit write failed.');
        fflush($handle);
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}
