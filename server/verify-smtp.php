<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/php/lib/enquiries.php';
$config = enquiry_mail_config();
$mail = new PHPMailer\PHPMailer\PHPMailer(true);
$mail->isSMTP();
$mail->Host = $config['host'];
$mail->Port = $config['port'];
$mail->SMTPAuth = true;
$mail->Username = $config['username'];
$mail->Password = $config['password'];
$mail->SMTPSecure = $config['encryption'];
$mail->Timeout = 15;
$mail->SMTPDebug = 0;
$mail->SMTPOptions = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false]];
if ($config['caFile'] !== '') $mail->SMTPOptions['ssl']['cafile'] = $config['caFile'];
try {
    $mail->smtpConnect();
    echo json_encode(['connected' => true, 'authenticated' => true]) . PHP_EOL;
    $mail->smtpClose();
} catch (Throwable $failure) {
    $error = $mail->getSMTPInstance()->getError();
    $safe = str_replace(array_filter([$config['password'], $config['username']]), '[redacted]', $failure->getMessage());
    $detail = str_replace(array_filter([$config['password'], $config['username']]), '[redacted]', $error['detail'] ?? '');
    echo json_encode(['connected' => false, 'error' => $safe, 'smtpCode' => $error['smtp_code'] ?? '', 'detail' => $detail]) . PHP_EOL;
    exit(1);
}
