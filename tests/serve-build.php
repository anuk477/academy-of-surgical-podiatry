<?php
// Local test router only. This file is not copied into the deployment build.
declare(strict_types=1);
$root = realpath($_SERVER['DOCUMENT_ROOT']);
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/api/enquiries.php') {
    if (getenv('ASP_TEST_LAST_REQUEST') && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        file_put_contents(getenv('ASP_TEST_LAST_REQUEST'), file_get_contents('php://input'));
    }
    require $root . '/api/enquiries.php'; return true;
}
$file = realpath($root . $path);
if ($file && str_starts_with($file, $root . DIRECTORY_SEPARATOR) && is_dir($file) && is_file($file . '/index.html')) {
    header('Content-Type: text/html; charset=utf-8');readfile($file . '/index.html');return true;
}
if ($file && str_starts_with($file, $root . DIRECTORY_SEPARATOR) && is_file($file)) return false;
$html = realpath($root . ($path === '/' ? '/index.html' : $path . '.html'));
if ($html && str_starts_with($html, $root . DIRECTORY_SEPARATOR) && is_file($html)) {
    header('Content-Type: text/html; charset=utf-8');
    readfile($html);
    return true;
}
http_response_code(404);
echo 'Not found';
