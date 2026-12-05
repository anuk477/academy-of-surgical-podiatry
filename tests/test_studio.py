"""Newsletter Studio integration tests. All SendGrid traffic goes to an isolated TLS fixture.
Run after npm run build. --serve keeps the browser fixture at localhost:8787.
No real contacts are changed and no external email is sent.
"""
import base64
import copy
import datetime
import http.cookiejar
import http.server
import ipaddress
import itertools
import json
import os
from pathlib import Path
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

ROOT = Path(__file__).resolve().parents[1]
SERVE = '--serve' in sys.argv
TEMP = tempfile.TemporaryDirectory(prefix='asp-studio-tests-')
TMP = Path(TEMP.name)
SENT = []
EXPORTS = []
STATE = {'mail_status': 202, 'pending': False, 'large': False}
LIST = '11111111-2222-3333-4444-555555555555'
PASSWORD = 'local-studio-test-only'

key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'Studio test fixture')])
now = datetime.datetime.now(datetime.timezone.utc)
cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
    .serial_number(x509.random_serial_number()).not_valid_before(now-datetime.timedelta(minutes=5))
    .not_valid_after(now+datetime.timedelta(days=2)).add_extension(x509.BasicConstraints(ca=True,path_length=None),True)
    .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address('127.0.0.1'))]),False).sign(key,hashes.SHA256()))
(TMP/'cert.pem').write_bytes(cert.public_bytes(serialization.Encoding.PEM))
(TMP/'key.pem').write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.TraditionalOpenSSL,serialization.NoEncryption()))
tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
tls.load_cert_chain(TMP/'cert.pem',TMP/'key.pem')

class Provider(http.server.BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def respond(self,value,status=200,content_type='application/json'):
        self.send_response(status);self.send_header('Content-Type',content_type);self.end_headers()
        self.wfile.write(value.encode() if isinstance(value,str) else json.dumps(value).encode())
    def do_GET(self):
        if self.path == '/contacts.csv':
            assert self.headers.get('Authorization') is None, 'Never forward the API key to export URLs'
            if STATE['large']:
                return self.respond('email,first_name,last_name\n'+''.join(f'person{i}@example.com,Person,{i}\n' for i in range(201)),content_type='text/csv')
            return self.respond('email,first_name,last_name\nalex@example.com,Alex,Smith\nALEX@example.com,Alex,Smith\ninvalid,,\npat@example.com,Pat,Jones\n',content_type='text/csv')
        assert self.headers.get('Authorization') == 'Bearer fixture-key'
        if self.path.startswith('/v3/marketing/lists'):
            self.respond({'result':[{'id':LIST,'name':'Academy news and programme updates','contact_count':2}]})
        elif self.path == '/v3/verified_senders':
            self.respond({'results':[{'id':123,'verified':True,'from_email':'info@academyofsurgicalpodiatry.co.uk','from_name':'Academy of Surgical Podiatry','reply_to':'info@academyofsurgicalpodiatry.co.uk','address':'Test academy address','city':'London','country':'United Kingdom'}]})
        elif self.path == '/v3/asm/groups': self.respond([{'id':99,'name':'Academy updates'}])
        elif self.path == '/v3/marketing/segments': self.respond({'results':[{'id':'segment-1','name':'Members'}]})
        elif self.path == '/v3/ips/pools': self.respond([{'name':'academy'}])
        elif self.path.startswith('/v3/marketing/contacts/exports/'):
            self.respond({'status':'pending' if STATE['pending'] else 'ready','urls':[f'https://127.0.0.1:{self.server.server_port}/contacts.csv']})
        else: self.respond({},404)
    def do_POST(self):
        assert self.headers.get('Authorization') == 'Bearer fixture-key'
        data = json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))) or '{}')
        if self.path == '/v3/marketing/contacts/exports':
            if not 16 <= data.get('max_file_size',5000) <= 2048:
                return self.respond({'errors':[{'field':'max_file_size','message':'export file size should be within the range of 16 MB and 2048 MB'}]},400)
            EXPORTS.append(data);self.respond({'id':'test-export'},202)
        elif self.path == '/v3/mail/batch': self.respond({'batch_id':'fixture-batch'})
        elif self.path == '/v3/mail/send': SENT.append(data);self.respond('',STATE['mail_status'])
        elif self.path == '/v3/user/scheduled_sends': self.respond({},201)
        else: self.respond({},404)

provider = http.server.ThreadingHTTPServer(('127.0.0.1',0),Provider)
provider.socket = tls.wrap_socket(provider.socket,server_side=True)
threading.Thread(target=provider.serve_forever,daemon=True).start()
site = TMP/'site'
shutil.copytree(ROOT/'dist',site)
library = site/'api/_lib/studio.php'
source = library.read_text(encoding='utf-8').replace('https://api.sendgrid.com',f'https://127.0.0.1:{provider.server_port}')
# This change is ONLY in the disposable fixture. Production export hosts remain restricted.
source = source.replace('amazonaws\\.com|sendgrid\\.net|sendgrid\\.com','127\\.0\\.0\\.1|amazonaws\\.com|sendgrid\\.net|sendgrid\\.com')
source = source.replace("$parts['port']!==443",f"$parts['port']!=={provider.server_port}")
library.write_text(source,encoding='utf-8')
php = str(ROOT/'tmp/php/php.exe') if (ROOT/'tmp/php/php.exe').exists() else shutil.which('php')
port = 8787 if SERVE else 8788
env = dict(os.environ,ASP_STUDIO_PASSWORD=PASSWORD,ASP_STUDIO_PASSWORD_HASH='',ASP_STUDIO_CONFIG=str(TMP/'missing.php'),
    ASP_NEWSLETTER_CONFIG=str(TMP/'missing-newsletter.php'),ASP_STUDIO_DATA_DIR=str(TMP/'private'),SENDGRID_API_KEY='fixture-key',SENDGRID_NEWSLETTER_LIST_ID=LIST)
args = [php,'-d','display_errors=0','-d',f'openssl.cafile={TMP / "cert.pem"}','-d','upload_max_filesize=6M','-d','post_max_size=8M']
if os.name == 'nt': args += ['-d',f'extension_dir={Path(php).parent / "ext"}','-d','extension=openssl','-d','extension=fileinfo']
process = subprocess.Popen(args+['-S',f'127.0.0.1:{port}','-t',str(site),str(ROOT/'tests/serve-build.php')],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
origin = f'http://127.0.0.1:{port}'
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
csrf = ''
def request(action,data=None,expected=200,extra=None):
    headers = {'Origin':origin,'X-Studio-CSRF':csrf,'Content-Type':'application/json'}
    headers.update(extra or {})
    req = urllib.request.Request(origin+'/api/studio.php?action='+action,data=None if data is None else json.dumps(data).encode(),headers=headers)
    try: response = opener.open(req)
    except urllib.error.HTTPError as e: response = e
    value = json.loads(response.read())
    assert response.status == expected,(action,response.status,value)
    return value
def upload(name,raw):
    boundary = 'StudioFixtureBoundary'
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\nContent-Type: application/octet-stream\r\n\r\n').encode()+raw+f'\r\n--{boundary}--\r\n'.encode()
    req = urllib.request.Request(origin+'/api/studio.php?action=upload',data=body,headers={'Origin':origin,'X-Studio-CSRF':csrf,'Content-Type':f'multipart/form-data; boundary={boundary}'})
    try: response=opener.open(req)
    except urllib.error.HTTPError as e: response=e
    return response.status,json.loads(response.read())
def snapshot(draft):
    draft=copy.deepcopy(draft);draft.pop('id',None);draft=request('save',draft)
    delivery=request('prepare',{'id':draft['id'],'version':draft['version']})
    return request('audience',{'deliveryId':delivery['id']})
def dispatch(delivery,expected=200):
    return request('dispatch',{'deliveryId':delivery['id'],'token':delivery['token'],'expectedCount':delivery['count'],'confirm':True},expected)

try:
    for attempt in range(60):
        try: session=request('session');break
        except urllib.error.URLError: time.sleep(.1)
    else: raise AssertionError('PHP fixture did not start')
    csrf=session['csrf']
    assert not session['authenticated']
    request('boot',expected=401)
    request('login',{'password':'wrong'},401)
    request('login',{'password':PASSWORD},403,{'Origin':'https://attacker.example'})
    request('login',{'password':PASSWORD},403,{'X-Studio-CSRF':'wrong'})
    session=request('login',{'password':PASSWORD});csrf=session['csrf']
    boot=request('boot')
    assert boot['defaults']['settings']['listIds']==[LIST]
    assert boot['defaults']['subject'].endswith(' Newsletter')
    assert len(boot['meta']['senders'])==1 and len(boot['meta']['groups'])==1
    draft=copy.deepcopy(boot['defaults'])
    draft['content']['intro']='A safe <script>alert(1)</script> & a new story.'
    preview=request('preview',draft)
    assert '<script>alert(1)</script>' not in preview['html'] and '&lt;script&gt;' in preview['html']
    assert '__intro__' not in preview['html'] and '{{' not in preview['html']
    assert 'https://academyofsurgicalpodiatry.co.uk/about' in preview['plain']
    section_text={'feature':'A shared commitment.', 'updateOne':'Learning with purpose', 'updateTwo':'Better questions.', 'membership':'Find your membership pathway', 'community':'Your experience.'}
    for choices in itertools.product([False,True],repeat=5):
        optional=copy.deepcopy(draft);optional['sections']=dict(zip(section_text,choices))
        result=request('preview',optional)
        for key,text in section_text.items():
            assert (text in result['html'])==optional['sections'][key],(key,choices)
            assert (text in result['plain'])==optional['sections'][key],(key,choices,'plain')
        assert 'ASP_SECTION:' not in result['html']
        assert ('FROM ACROSS THE ACADEMY' in result['html'])==(choices[1] or choices[2])
        assert ('class="column-gap"' in result['html'])==(choices[1] and choices[2])
        if choices[1] != choices[2]: assert 'class="stack" width="100%"' in result['html']
        for tag in ['table','tr','td']:
            import re
            assert len(re.findall(r'<'+tag+r'\b',result['html']))==len(re.findall(r'</'+tag+r'>',result['html'])),(tag,choices)
    legacy=copy.deepcopy(draft);legacy.pop('sections',None)
    assert all(text in request('preview',legacy)['html'] for text in section_text.values())
    optional=copy.deepcopy(draft);optional['sections']={key:False for key in section_text}
    optional['content']['featureBody']=''
    optional['content']['featureUrl']=''
    optional=request('save',optional)
    reopened=request('draft&id='+optional['id'])
    assert reopened['sections']==optional['sections']
    assert reopened['content']['updateOneTitle']=='Learning with purpose','Omitted content must be preserved'
    request('test',{'id':optional['id'],'version':optional['version'],'emails':['alex@example.com']})
    for part in SENT[-1]['content']:
        assert not any(text in part['value'] for text in section_text.values()),'Sent content must respect section choices'
    optional['sections']['feature']=True
    request('preview',optional,422)
    invalid=copy.deepcopy(draft);invalid['content']['featureUrl']='javascript:alert(1)'
    request('save',invalid,422)
    status,file=upload('brief.txt',b'Academy attachment fixture\n');assert status==200,(status,file)
    assert upload('bad.html',b'<html>not allowed</html>')[0]==422
    draft['attachments']=[file['id']]
    saved=request('save',draft);assert saved['version']==1 and saved['files'][0]['name']=='brief.txt'
    stale=copy.deepcopy(saved);saved=request('save',saved);request('save',stale,409)
    request('save',saved,403,{'X-Studio-CSRF':'wrong'})
    request('test',{'id':saved['id'],'version':saved['version'],'emails':['alex@example.com']})
    payload=SENT[-1]
    assert payload['subject'].startswith('Test') and base64.b64decode(payload['attachments'][0]['content'])==b'Academy attachment fixture\n'
    assert payload['attachments'][0]['disposition']=='attachment'
    assert '--ASP_UNSUBSCRIBE--' in payload['content'][1]['value']
    assert payload['tracking_settings']['subscription_tracking']=={'enable':True,'substitution_tag':'--ASP_UNSUBSCRIBE--'}
    STATE['pending']=True
    delivery=snapshot(saved);assert delivery['status']=='preparing'
    STATE['pending']=False
    delivery=request('audience',{'deliveryId':delivery['id']});assert delivery['count']==2
    same=request('prepare',{'id':delivery['document']['id'],'version':delivery['document']['version']})
    assert same['id']==delivery['id'],'Repeated preparation must reuse the existing delivery'
    assert EXPORTS[-1]['notifications']=={'email':False} and EXPORTS[-1]['list_ids']==[LIST]
    assert EXPORTS[-1]['max_file_size']==16
    before=len(SENT)
    request('dispatch',{'deliveryId':delivery['id'],'token':delivery['token'],'confirm':False,'expectedCount':2},409)
    assert len(SENT)==before
    result=dispatch(delivery);assert result['status']=='accepted' and result['accepted']==2
    assert all(len(p['to'])==1 and 'cc' not in p for p in SENT[-1]['personalizations'])
    assert len(SENT[-1]['personalizations'])==2
    before=len(SENT);dispatch(delivery);assert len(SENT)==before,'A repeated confirmation must not resend'
    assert request('prepare',{'id':delivery['document']['id'],'version':delivery['document']['version']})['status']=='accepted'
    STATE['large']=True
    delivery=snapshot(saved);assert delivery['count']==201
    result=dispatch(delivery);assert result['status']=='sending' and result['accepted']==200
    result=dispatch(delivery);assert result['status']=='accepted' and result['accepted']==201
    assert len(SENT[-1]['personalizations'])==1
    STATE['large']=False
    delivery=snapshot(saved);STATE['mail_status']=500
    result=dispatch(delivery);assert result['status']=='needs_review'
    before=len(SENT);dispatch(delivery,409);assert len(SENT)==before
    STATE['mail_status']=403;delivery=snapshot(saved);assert dispatch(delivery)['status']=='blocked'
    STATE['mail_status']=202;assert dispatch(delivery)['status']=='accepted'
    scheduled=copy.deepcopy(saved);scheduled.pop('id');scheduled['settings']['unsubscribe']='99'
    scheduled['settings']['sendAt']=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=2)).isoformat()
    scheduled=request('save',scheduled);delivery=snapshot(scheduled);assert dispatch(delivery)['status']=='scheduled'
    assert SENT[-1]['asm']=={'group_id':99} and 'send_at' in SENT[-1] and SENT[-1]['batch_id']=='fixture-batch'
    assert '<%asm_group_unsubscribe_raw_url%>' in SENT[-1]['content'][1]['value']
    result=request('cancel',{'deliveryId':delivery['id'],'token':delivery['token'],'confirm':True});assert result['status']=='cancelled'
    assert len(request('boot')['deliveries'])>=5
    # Deletion is reversible and cannot silently erase a newer version or campaign history.
    request('delete',{'id':saved['id'],'version':saved['version'],'confirm':False},422)
    request('delete',{'id':saved['id'],'version':saved['version'],'confirm':True},403,{'X-Studio-CSRF':'wrong'})
    request('delete',{'id':saved['id'],'version':saved['version']-1,'confirm':True},409)
    request('delete',{'id':saved['id'],'version':saved['version'],'confirm':True})
    account=request('boot')
    assert saved['id'] not in [item['id'] for item in account['drafts']]
    deleted=next(item for item in account['trash'] if item['id']==saved['id'])
    request('draft&id='+saved['id'],expected=404)
    request('save',saved,409)
    request('prepare',{'id':saved['id'],'version':saved['version']},404)
    assert request('delivery&id='+delivery['id'])['status']=='cancelled'
    request('restore',{'id':saved['id'],'version':saved['version'],'confirm':True},409)
    request('restore',{'id':deleted['id'],'version':deleted['version'],'confirm':True})
    restored=request('draft&id='+saved['id'])
    assert restored['version']==saved['version']+2
    assert restored['content']==saved['content'] and restored['files']==saved['files']
    assert saved['id'] not in [item['id'] for item in request('boot')['trash']]
    request('logout',{});request('boot',expected=401)
    csrf=request('session')['csrf']
    request('delete',{'id':saved['id'],'version':restored['version'],'confirm':True},401)
    print('PASS: Studio authentication, CSRF, private drafts, safe preview, uploads, native attachments, audience deduplication, individual recipients, batched delivery, replay protection, uncertain responses, scheduling, cancellation and logout.')
    if SERVE:
        print(f'Browser fixture: {origin}/studio/ | password: {PASSWORD}',flush=True)
        while True: time.sleep(1)
finally:
    process.terminate();process.wait(timeout=10);provider.shutdown();TEMP.cleanup()
