<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
ini_set('display_errors', '0');
require_once (is_dir(__DIR__ . '/_lib') ? __DIR__ . '/_lib' : dirname(__DIR__) . '/lib') . '/studio.php';

function studio_reply(int $status, array $data): never {
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}
try {
    $config = studio_config();
    $local = PHP_SAPI === 'cli-server' && preg_match('/^(localhost|127\.0\.0\.1)(:[0-9]+)?$/', $_SERVER['HTTP_HOST'] ?? '');
    $secure = ($_SERVER['HTTPS'] ?? '') === 'on';
    if (!$local && !$secure) throw new StudioError(403, 'Open the studio using its secure HTTPS address.');
    if ($config['password'] === '' && $config['passwordHash'] === '') throw new StudioError(503, 'The studio login has not been configured. Contact your administrator.');
    ini_set('session.use_strict_mode', '1');
    session_name('ASPSTUDIO');
    session_set_cookie_params(['lifetime'=>0, 'path'=>'/api', 'secure'=>$secure, 'httponly'=>true, 'samesite'=>'Strict']);
    session_start();
    $fingerprint = hash('sha256', $config['passwordHash'] . $config['password']);
    $authenticated = ($_SESSION['expires'] ?? 0) > time() && hash_equals($fingerprint, $_SESSION['passwordVersion'] ?? '');
    if (!$authenticated) unset($_SESSION['passwordVersion'], $_SESSION['expires']);
    $_SESSION['csrf'] ??= bin2hex(random_bytes(24));
    $csrf = $_SESSION['csrf'];
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    $action = $_GET['action'] ?? 'session';
    if (!is_string($action)) throw new StudioError(400, 'Invalid studio request.');
    if ($method === 'GET' && $action === 'session') studio_reply(200, ['authenticated'=>$authenticated, 'csrf'=>$csrf]);
    if ($method === 'POST') {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        $origins = [$config['origin'], 'https://academyofsurgicalpodiatry.co.uk', 'https://www.academyofsurgicalpodiatry.co.uk'];
        if ($local) array_push($origins, 'http://localhost:5173','http://127.0.0.1:5173','http://localhost:4173','http://127.0.0.1:4173','http://'.$_SERVER['HTTP_HOST']);
        if (!in_array($origin, $origins, true) || !hash_equals($csrf, $_SERVER['HTTP_X_STUDIO_CSRF'] ?? '')) throw new StudioError(403, 'Your studio session has changed. Refresh the page and try again.');
        if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > ($action === 'upload' ? 6*1024*1024 : 350000)) throw new StudioError(413, 'This request is too large.');
        if ($action === 'upload') $input = [];
        else {
            if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') throw new StudioError(415, 'Use the studio controls to continue.');
            try { $input = json_decode(file_get_contents('php://input', false, null, 0, 350001), true, 32, JSON_THROW_ON_ERROR); }
            catch (JsonException $e) { throw new StudioError(400, 'The request could not be read.'); }
            if (!is_array($input) || array_is_list($input) && $input !== []) throw new StudioError(400, 'Invalid studio request.');
        }
        if ($action === 'login') {
            $path = studio_dir('security').'/login-'.hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown').'.json';
            $h=fopen($path,'c+');flock($h,LOCK_EX);
            try {
                $attempts=json_decode(stream_get_contents($h),true) ?: ['start'=>time(),'count'=>0];
                if ($attempts['start'] < time()-900) $attempts=['start'=>time(),'count'=>0];
                if ($attempts['count'] >= 5) { header('Retry-After: 900'); throw new StudioError(429,'Too many login attempts. Try again in 15 minutes.'); }
                $password = $input['password'] ?? '';
                $valid = is_string($password) && strlen($password)<=1024 && ($config['passwordHash'] !== '' ? password_verify($password,$config['passwordHash']) : hash_equals($config['password'],$password));
                $attempts['count']=$valid?0:$attempts['count']+1;studio_write_handle($h,$attempts);@chmod($path,0600);
                if (!$valid) throw new StudioError(401,'The password is incorrect. Please try again.');
            } finally {flock($h,LOCK_UN);fclose($h);}
            session_regenerate_id(true);
            $_SESSION=['passwordVersion'=>$fingerprint, 'expires'=>time()+8*3600, 'csrf'=>bin2hex(random_bytes(24))];
            studio_reply(200,['authenticated'=>true,'csrf'=>$_SESSION['csrf']]);
        }
    } elseif ($method !== 'GET') { header('Allow: GET, POST'); throw new StudioError(405,'Use the studio to continue.'); }
    if (!$authenticated) throw new StudioError(401, 'Sign in to the newsletter studio.');
    if ($method==='POST' && $action==='logout') { $_SESSION=[]; session_destroy(); studio_reply(200,['ok'=>true]); }
    // Release the PHP session lock before provider calls, uploads or delivery work.
    session_write_close();
    if ($method === 'GET') {
        $data=match($action) {
            'boot'=>['meta'=>studio_metadata(isset($_GET['refresh'])), 'defaults'=>studio_defaults(), 'drafts'=>studio_summaries(), 'trash'=>studio_summaries(true), 'deliveries'=>studio_deliveries()],
            'draft'=>studio_public_draft(studio_active_draft(studio_id($_GET['id'] ?? null))),
            'delivery'=>studio_delivery_public(studio_read('deliveries',studio_id($_GET['id'] ?? null))),
            default=>throw new StudioError(404,'Studio action not found.'),
        };
    } else {
        $data=match($action) {
            'save'=>studio_save($input),
            'delete'=>studio_delete_draft($input),
            'restore'=>studio_delete_draft($input,true),
            'preview'=>studio_render(studio_validate($input),true),
            'upload'=>studio_upload($_FILES['file'] ?? []),
            'prepare'=>studio_prepare($input),
            'audience'=>studio_audience($input),
            'test'=>studio_test($input),
            'dispatch'=>studio_dispatch($input),
            'cancel'=>studio_cancel($input),
            default=>throw new StudioError(404,'Studio action not found.'),
        };
    }
    studio_reply(200,$data);
} catch (StudioError $error) { studio_reply($error->status,['message'=>$error->getMessage()]); }
catch (Throwable $error) { error_log('ASP studio operation failed: '.get_class($error)); studio_reply(500,['message'=>'The studio could not complete this request. Please try again or contact your administrator.']); }
