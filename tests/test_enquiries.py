"""Integration tests using a loopback TLS SMTP server; no external email is sent.

Requires PHP 8.2+ and Python cryptography. Run after npm run build.
Use --serve to keep the isolated browser test server running at localhost:8765.
"""
import datetime
import email
from email import policy
import ipaddress
import http.server
import json
import os
from pathlib import Path
import shutil
import socketserver
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import urllib.parse
import uuid

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

ROOT = Path(__file__).resolve().parents[1]
SERVE = '--serve' in sys.argv
REAL_TURNSTILE = '--real-turnstile' in sys.argv
TEMP = tempfile.TemporaryDirectory(prefix='asp-enquiry-tests-')
TMP = Path(TEMP.name)
CAPTURED = []
STATE = {'reject': False, 'delay': 0}
VERIFIED_TOKENS = set()
NEWSLETTER_REQUESTS = []
WELCOME_REQUESTS = []
NEWSLETTER_LOOKUPS = []
EXISTING_CONTACTS = set()
SUPPRESSED_CONTACTS = set()
NEWSLETTER_FIELDS = dict(full_name='e1_T', consented_at='e2_T', consent_source='e3_T', consent_text='e4_T')
NEWSLETTER_LIST_ID = '11111111-2222-3333-4444-555555555555'

key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'ASP local SMTP test')])
now = datetime.datetime.now(datetime.timezone.utc)
certificate = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
    .serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(minutes=5))
    .not_valid_after(now + datetime.timedelta(days=2))
    .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
    .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address('127.0.0.1'))]), critical=False)
    .sign(key, hashes.SHA256()))
(TMP / 'certificate.pem').write_bytes(certificate.public_bytes(serialization.Encoding.PEM))
(TMP / 'key.pem').write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL, serialization.NoEncryption()))
tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
tls.minimum_version = ssl.TLSVersion.TLSv1_2
tls.load_cert_chain(TMP / 'certificate.pem', TMP / 'key.pem')


class SMTPHandler(socketserver.StreamRequestHandler):
    def handle(self):
        self.wfile.write(b'220 localhost test SMTP\r\n')
        auth_stage = 0
        while line := self.rfile.readline():
            if auth_stage:
                auth_stage += 1
                self.wfile.write(b'334 UGFzc3dvcmQ6\r\n' if auth_stage == 2 else b'235 Authentication successful\r\n')
                if auth_stage == 3: auth_stage = 0
                continue
            command = line.decode('utf-8', errors='replace').strip()
            if command.upper().startswith(('EHLO', 'HELO')):
                self.wfile.write(b'250-localhost\r\n250-AUTH LOGIN PLAIN\r\n250 8BITMIME\r\n')
            elif command.upper().startswith('AUTH PLAIN'):
                self.wfile.write(b'235 Authentication successful\r\n')
            elif command.upper().startswith('AUTH LOGIN'):
                auth_stage = 1
                self.wfile.write(b'334 VXNlcm5hbWU6\r\n')
            elif command.upper().startswith(('MAIL FROM', 'RCPT TO', 'RSET')):
                self.wfile.write(b'250 OK\r\n')
            elif command.upper() == 'DATA':
                self.wfile.write(b'354 End with a dot\r\n')
                parts = []
                while (part := self.rfile.readline()) != b'.\r\n':
                    if not part: return
                    parts.append(part[1:] if part.startswith(b'..') else part)
                time.sleep(STATE.pop('delay', 0))
                if STATE.pop('reject', False):
                    self.wfile.write(b'451 Temporary test delivery failure\r\n')
                else:
                    CAPTURED.append(email.message_from_bytes(b''.join(parts), policy=policy.default))
                    self.wfile.write(b'250 Message accepted\r\n')
            elif command.upper() == 'QUIT':
                self.wfile.write(b'221 Bye\r\n')
                return
            else: self.wfile.write(b'250 OK\r\n')


class SMTPServer(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True

    def get_request(self):
        connection, address = super().get_request()
        return tls.wrap_socket(connection, server_side=True), address


smtp = SMTPServer(('127.0.0.1', 0), SMTPHandler)
threading.Thread(target=smtp.serve_forever, daemon=True).start()


class SiteverifyHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args): pass

    def provider_response(self, data, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode() if data is not None else b'')

    def do_GET(self):
        assert self.headers.get('Authorization') == 'Bearer local-newsletter-key'
        if self.path.startswith('/v3/asm/suppressions/global/'):
            address = urllib.parse.unquote(self.path.rsplit('/',1)[1])
            return self.provider_response({'recipient_email':address} if address in SUPPRESSED_CONTACTS else {})
        if self.path == '/v3/verified_senders':
            return self.provider_response({'results':[{'verified':True,'from_email':'info@academyofsurgicalpodiatry.co.uk','address':'66 Station Road','city':'London','zip':'E4 7BA','country':'GBR'}]})
        self.provider_response({},404)

    def do_PUT(self):
        assert self.path == '/v3/marketing/contacts'
        assert self.headers.get('Authorization') == 'Bearer local-newsletter-key'
        data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        NEWSLETTER_REQUESTS.append(data)
        scenario = STATE.pop('newsletter_failure', '')
        self.send_response(403 if scenario == 'permission' else 429 if scenario == 'rate' else 202)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        result = {} if scenario == 'no-job' else {'job_id': str(uuid.uuid4())}
        self.wfile.write(b'{broken' if scenario == 'malformed' else json.dumps(result).encode())
        if not scenario: EXISTING_CONTACTS.add(data['contacts'][0]['email'])

    def do_POST(self):
        if self.path.startswith('/v3/'):
            assert self.headers.get('Authorization') == 'Bearer local-newsletter-key'
            data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            if self.path == '/v3/marketing/contacts/search/emails':
                NEWSLETTER_LOOKUPS.append(data)
                address=data['emails'][0]
                if STATE.pop('lookup_failure',False): return self.provider_response({},503)
                return self.provider_response({'result':{address:{'contact':{'email':address,'list_ids':[NEWSLETTER_LIST_ID]}}}} if address in EXISTING_CONTACTS else {},200 if address in EXISTING_CONTACTS else 404)
            assert self.path == '/v3/mail/send'
            WELCOME_REQUESTS.append(data)
            return self.provider_response(None,STATE.pop('welcome_status',202))
        data = urllib.parse.parse_qs(self.rfile.read(int(self.headers['Content-Length'])).decode())
        token = data.get('response', [''])[0]
        assert data.get('secret') == ['local-test-secret']
        assert data.get('remoteip') == ['127.0.0.1']
        result = {'success': True, 'action': 'enquiry', 'hostname': '127.0.0.1'}
        status = 200
        if (token in VERIFIED_TOKENS and token != 'XXXX.DUMMY.TOKEN.XXXX') or token == 'expired': result = {'success': False, 'error-codes': ['timeout-or-duplicate']}
        elif token == 'invalid': result = {'success': False, 'error-codes': ['invalid-input-response']}
        elif token == 'wrong-host': result['hostname'] = 'other.example'
        elif token == 'wrong-action': result['action'] = 'login'
        elif token == 'truthy-success': result['success'] = 'true'
        elif token == 'upstream-failure': status = 503
        VERIFIED_TOKENS.add(token)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(b'{invalid' if token == 'malformed-response' else json.dumps(result).encode())


siteverify = http.server.ThreadingHTTPServer(('127.0.0.1', 0), SiteverifyHandler)
siteverify.socket = tls.wrap_socket(siteverify.socket, server_side=True)
threading.Thread(target=siteverify.serve_forever, daemon=True).start()
test_root = TMP / 'site'
shutil.copytree(ROOT / 'dist', test_root)
if not REAL_TURNSTILE:
    # Change only a disposable test copy. Production always calls the fixed Cloudflare HTTPS endpoint.
    verifier_file = test_root / 'api/_lib/turnstile.php'
    verifier_file.write_text(verifier_file.read_text().replace(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        f'https://127.0.0.1:{siteverify.server_address[1]}/siteverify'))
    newsletter_file = test_root / 'api/_lib/newsletter.php'
    newsletter_file.write_text(newsletter_file.read_text().replace(
        'https://api.sendgrid.com',
        f'https://127.0.0.1:{siteverify.server_address[1]}'))
    if SERVE:
        # Official test widget in a disposable fixture only, never in the published build.
        for asset in (test_root / 'assets').glob('*.js'):
            asset.write_text(asset.read_text(encoding='utf-8').replace('0x4AAAAAAGg784aduc2OkKal', '1x00000000000000000000AA'), encoding='utf-8')
php = os.environ.get('PHP_BINARY') or (str(ROOT / 'tmp/php/php.exe') if (ROOT / 'tmp/php/php.exe').exists() else shutil.which('php'))
assert php, 'Set PHP_BINARY to your PHP executable.'
env = dict(os.environ, ASP_MAIL_TRANSPORT='smtp', ASP_SMTP_HOST='127.0.0.1',
    ASP_SMTP_PORT=str(smtp.server_address[1]), ASP_SMTP_USERNAME='local-test', ASP_SMTP_PASSWORD='local-test',
    ASP_SMTP_ENCRYPTION='ssl', ASP_SMTP_CA_FILE=str(TMP / 'certificate.pem'), ASP_RATE_LIMIT_DIR=str(TMP / 'limits'))
env.update(ASP_NEWSLETTER_DATA_DIR=str(TMP/'welcome-records'),SENDGRID_WELCOME_ENABLED='1')
if not REAL_TURNSTILE:
    env.update(TURNSTILE_SECRET='local-test-secret', TURNSTILE_HOSTNAMES='127.0.0.1')
    env.update(SENDGRID_API_KEY='local-newsletter-key', SENDGRID_NEWSLETTER_LIST_ID=NEWSLETTER_LIST_ID, SENDGRID_NEWSLETTER_FIELDS=json.dumps(NEWSLETTER_FIELDS))
else:
    env['ASP_TEST_LAST_REQUEST'] = str(TMP / 'last-request.json')
    # Browser verification must never import synthetic contacts into a real subscriber list.
    env.update(SENDGRID_API_KEY='', SENDGRID_NEWSLETTER_LIST_ID='', SENDGRID_NEWSLETTER_FIELDS='')
port = 8765 if SERVE else 8766
args = [php, '-d', 'display_errors=0']
if not REAL_TURNSTILE: args += ['-d', f'openssl.cafile={TMP / "certificate.pem"}']
if os.name == 'nt': args += ['-d', f'extension_dir={Path(php).parent / "ext"}', '-d', 'extension=openssl']
args += ['-S', f'127.0.0.1:{port}', '-t', str(test_root), str(ROOT / 'tests/serve-build.php')]
process = subprocess.Popen(args, cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
origin = f'http://127.0.0.1:{port}'


def request(body=None, method='POST', request_origin=origin, content_type='application/json'):
    if isinstance(body, dict) and body.get('cf-turnstile-response') == 'fresh-token':
        body = {**body, 'cf-turnstile-response': str(uuid.uuid4())}
    raw = json.dumps(body).encode() if isinstance(body, (dict, list)) else body
    req = urllib.request.Request(origin + '/api/enquiries.php', data=raw, method=method,
        headers={'Content-Type': content_type, 'Origin': request_origin})
    try:
        response = urllib.request.urlopen(req, timeout=30)
    except urllib.error.HTTPError as failure:
        response = failure
    with response:
        return response.status, json.loads(response.read()), response.headers


def reset_limits():
    (TMP / 'limits/limits.json').unlink(missing_ok=True)


try:
    for attempt in range(60):
        try:
            status, _, _ = request(method='GET')
            if status == 405: break
        except (urllib.error.URLError, ConnectionError): time.sleep(0.1)
    else: raise AssertionError('PHP test server did not start')

    valid = dict(fullName='Test User', email='test@example.com', profession='Advanced nurse', interest='research', message='', marketingConsent=False, website='', **{'cf-turnstile-response': 'fresh-token'})
    if REAL_TURNSTILE:
        assert SERVE, 'Real verification is for browser tests only.'
        print(f'Real Turnstile / loopback SMTP browser server: {origin}/contact#interest', flush=True)
        for command in sys.stdin:
            command = command.strip()
            if command == 'reject': STATE['reject'] = True
            elif command == 'newsletter-fail': STATE['newsletter_failure'] = 'permission'
            elif command == 'count': print(f'Captured messages: {len(CAPTURED)}', flush=True)
            elif command == 'replay':
                body = json.loads((TMP / 'last-request.json').read_text())
                count = len(CAPTURED)
                # Cloudflare documents eventually consistent replay detection; wait for propagation.
                time.sleep(6)
                status, _, _ = request(body)
                assert status == 403 and len(CAPTURED) == count
                print('PASS: real redeemed token replay rejected; no further email sent.', flush=True)
            elif command == 'reset': reset_limits(); CAPTURED.clear()
            elif command == 'quit': break
        sys.exit(0)
    for body, expected in [
        ({**valid, 'fullName': '   '}, 422),
        ({**valid, 'email': 'bad-email'}, 422),
        ({**valid, 'email': 'test@example.com\r\nBcc: other@example.com'}, 422),
        ({**valid, 'fullName': 'Name\r\nBcc: other@example.com'}, 422),
        ({**valid, 'interest': 'arbitrary'}, 422),
        ({**valid, 'marketingConsent': 'false'}, 422),
        ({**valid, 'message': 'x' * 3001}, 422),
        ({**valid, 'website': 'https://spam.example'}, 422),
        (b'{invalid', 400), (b'x' * 16385, 413),
    ]:
        assert request(body)[0] == expected
    assert request(valid, request_origin='https://other.example')[0] == 403
    assert request(valid, content_type='text/plain')[0] == 415
    assert not CAPTURED
    assert not NEWSLETTER_REQUESTS
    assert not NEWSLETTER_LOOKUPS and not WELCOME_REQUESTS

    for token, expected in [(None, 403), ('', 403), (123, 403), ('x' * 2049, 403),
        ('invalid', 403), ('expired', 403), ('wrong-host', 403), ('wrong-action', 403),
        ('truthy-success', 403), ('upstream-failure', 503), ('malformed-response', 503)]:
        reset_limits()
        assert request({**valid, 'cf-turnstile-response': token})[0] == expected, token
        assert not CAPTURED
        assert not NEWSLETTER_REQUESTS
    reset_limits()

    status, result, _ = request({**valid, 'to': 'other@example.com'})
    assert status == 200 and result['ok'] and result['reference']
    mail = CAPTURED[-1]
    assert mail['To'] == 'info@academyofsurgicalpodiatry.co.uk'
    assert 'info@academyofsurgicalpodiatry.co.uk' in mail['From']
    assert 'test@example.com' in mail['Reply-To']
    assert '(No additional message)' in mail.get_content()
    assert 'No, not opted in.' in mail.get_content()
    assert result['newsletter'] == 'not_requested'
    assert not NEWSLETTER_REQUESTS

    reset_limits()
    replay = {**valid, 'cf-turnstile-response': 'replay-test'}
    assert request(replay)[0] == 200
    assert request(replay)[0] == 403
    assert len(CAPTURED) == 2
    CAPTURED.pop()
    reset_limits()
    assert request(valid)[0] == 200
    CAPTURED.pop()
    reset_limits()

    consented = {**valid, 'message': 'Research & teaching\nAdditional detail.', 'marketingConsent': True}
    status, result, _ = request(consented)
    assert status == 200 and result['newsletter'] == 'pending'
    assert 'Research & teaching\nAdditional detail.' in CAPTURED[-1].get_content().replace('\r\n', '\n')
    assert 'Yes, explicitly requested.' in CAPTURED[-1].get_content()
    assert 'Consent recorded at (UTC):' in CAPTURED[-1].get_content()
    assert len(NEWSLETTER_REQUESTS) == 1
    assert len(WELCOME_REQUESTS)==1 and result['welcome']=='accepted'
    welcome=WELCOME_REQUESTS[-1]
    assert welcome['subject']=='Welcome to the newsletter'
    assert welcome['from']['email']=='info@academyofsurgicalpodiatry.co.uk'
    assert welcome['personalizations']==[{'to':[{'email':'test@example.com','name':'Test User'}]}]
    assert 'Hello Test,' in welcome['content'][1]['value']
    assert 'Additional detail' not in json.dumps(welcome) and '"profession":' not in json.dumps(welcome)
    assert welcome['tracking_settings']['subscription_tracking']=={'enable':True,'substitution_tag':'--ASP_WELCOME_UNSUBSCRIBE--'}
    assert '--ASP_WELCOME_UNSUBSCRIBE--' in welcome['content'][0]['value'] and '--ASP_WELCOME_UNSUBSCRIBE--' in welcome['content'][1]['value']
    assert welcome['mail_settings']['bypass_list_management']['enable'] is False
    payload = NEWSLETTER_REQUESTS[-1]
    assert payload['list_ids'] == [NEWSLETTER_LIST_ID]
    contact = payload['contacts'][0]
    assert set(contact) == {'email', 'first_name', 'last_name', 'custom_fields'}
    assert contact['email'] == 'test@example.com' and contact['first_name'] == 'Test' and contact['last_name'] == 'User'
    assert contact['custom_fields']['e1_T'] == 'Test User'
    assert contact['custom_fields']['e2_T'].endswith('Z')
    assert contact['custom_fields']['e3_T'] == 'https://academyofsurgicalpodiatry.co.uk/contact#interest'
    assert contact['custom_fields']['e4_T'] == 'I would like optional Academy news and programme updates by email.'
    assert 'profession' not in json.dumps(payload) and 'Additional detail' not in json.dumps(payload)
    for _ in range(4): assert request(valid)[0] == 200
    assert request(valid)[0] == 429
    assert len(CAPTURED) == 6

    reset_limits()
    STATE['reject'] = True
    status, result, _ = request(valid)
    assert status == 503 and result['ok'] is False and len(CAPTURED) == 6
    assert request(valid)[0] == 200
    assert len(NEWSLETTER_REQUESTS) == 1

    for failure in ['permission', 'rate', 'malformed', 'no-job']:
        reset_limits()
        previous = len(CAPTURED)
        STATE['newsletter_failure'] = failure
        status, result, _ = request(consented)
        assert status == 200 and result['ok'] and result['newsletter'] == 'failed'
        assert len(CAPTURED) == previous + 1
    reset_limits()
    previous = len(NEWSLETTER_REQUESTS)
    STATE['reject'] = True
    assert request(consented)[0] == 503
    assert len(NEWSLETTER_REQUESTS) == previous
    reset_limits()
    long_name = '\u00c9' * 60 + ' ' + '\u00d6' * 30
    status, result, _ = request({**consented, 'fullName': long_name, 'email': 'Test@Example.com', 'list_ids': ['attacker-list']})
    assert status == 200 and result['newsletter'] == 'pending'
    contact = NEWSLETTER_REQUESTS[-1]['contacts'][0]
    assert contact['email'] == 'test@example.com'
    assert len(contact['first_name']) == 50 and contact['custom_fields']['e1_T'] == long_name
    assert NEWSLETTER_REQUESTS[-1]['list_ids'] == [NEWSLETTER_LIST_ID]
    assert request(valid)[1]['newsletter'] == 'not_requested'
    assert len(NEWSLETTER_REQUESTS) == previous + 1
    assert len(WELCOME_REQUESTS)==1,'Repeat submissions must not send duplicate welcomes'

    # Existing members and global unsubscribes must not receive another welcome.
    for address, expected in [('existing@example.com','existing'),('suppressed@example.com','suppressed')]:
        reset_limits()
        (EXISTING_CONTACTS if expected=='existing' else SUPPRESSED_CONTACTS).add(address)
        before=len(WELCOME_REQUESTS)
        status,result,_=request({**consented,'email':address})
        assert status==200 and result['newsletter']=='pending' and result['welcome']==expected
        assert len(WELCOME_REQUESTS)==before
    assert 'suppressed@example.com' in SUPPRESSED_CONTACTS
    reset_limits()
    status,result,_=request({**consented,'email':'new-welcome@example.com','fullName':'<script>alert(1)</script> Person'})
    assert result['welcome']=='accepted'
    assert '<script>alert(1)</script>' not in WELCOME_REQUESTS[-1]['content'][1]['value']
    assert '&lt;script&gt;' in WELCOME_REQUESTS[-1]['content'][1]['value']

    # A rejected welcome does not undo the enquiry or list import; uncertain sends cannot auto-repeat.
    for provider_status,expected in [(403,'failed'),(503,'needs_review')]:
        reset_limits()
        address=f'welcome-{provider_status}@example.com'
        STATE['welcome_status']=provider_status
        status,result,_=request({**consented,'email':address})
        assert status==200 and result['newsletter']=='pending' and result['welcome']==expected
        before=len(WELCOME_REQUESTS)
        status,result,_=request({**consented,'email':address})
        assert len(WELCOME_REQUESTS)==before+(provider_status==403)
    reset_limits()
    before=len(WELCOME_REQUESTS)
    STATE['newsletter_failure']='permission'
    assert request({**consented,'email':'import-failure@example.com'})[1]['newsletter']=='failed'
    assert len(WELCOME_REQUESTS)==before
    STATE['lookup_failure']=True
    status,result,_=request({**consented,'email':'lookup-failure@example.com'})
    assert status==200 and result['newsletter']=='pending' and result['welcome']=='failed'
    assert len(WELCOME_REQUESTS)==before
    for record in (TMP/'welcome-records').glob('*.json'):
        text=record.read_text()
        assert '@example.com' not in text and 'Test User' not in text
    (test_root/'welcome-preview.html').write_text(welcome['content'][1]['value'].replace('--ASP_WELCOME_UNSUBSCRIBE--','#preview'),encoding='utf-8')
    print('PASS: consent-only SendGrid imports, fixed list, name/email and consent evidence, no message sharing, queued/failure handling, Unicode names, Turnstile, validation, TLS SMTP, rate limits and recovery.', flush=True)

    if SERVE:
        reset_limits()
        CAPTURED.clear()
        print(f'Browser test server: {origin}/contact#interest (loopback SMTP only)', flush=True)
        for command in sys.stdin:
            command = command.strip()
            if command == 'reject': STATE['reject'] = True
            elif command == 'slow': STATE['delay'] = 3
            elif command == 'reset': reset_limits(); CAPTURED.clear()
            elif command == 'count': print(f'Captured messages: {len(CAPTURED)}', flush=True)
            elif command == 'quit': break
except Exception:
    raise
finally:
    process.terminate()
    process.wait(timeout=10)
    smtp.shutdown()
    smtp.server_close()
    siteverify.shutdown()
    siteverify.server_close()
    TEMP.cleanup()
