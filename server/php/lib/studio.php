<?php
declare(strict_types=1);

final class StudioError extends RuntimeException {
    public function __construct(public readonly int $status, string $message, public readonly array $details = []) { parent::__construct($message); }
}
function studio_config(): array {
    $root = dirname(__DIR__, 3);
    $path = getenv('ASP_STUDIO_CONFIG') ?: $root . '/asp-studio-config.php';
    $private = is_file($path) ? require $path : [];
    $newsletterPath = getenv('ASP_NEWSLETTER_CONFIG') ?: $root . '/asp-newsletter-config.php';
    $newsletter = is_file($newsletterPath) ? require $newsletterPath : [];
    if (!is_array($private) || !is_array($newsletter)) throw new StudioError(503, 'The private studio configuration needs administrator attention.');
    return [
        'password' => getenv('ASP_STUDIO_PASSWORD') ?: '',
        'passwordHash' => getenv('ASP_STUDIO_PASSWORD_HASH') ?: ($private['passwordHash'] ?? ''),
        'apiKey' => getenv('SENDGRID_API_KEY') ?: ($private['apiKey'] ?? $newsletter['apiKey'] ?? ''),
        'listId' => getenv('SENDGRID_NEWSLETTER_LIST_ID') ?: ($newsletter['listId'] ?? ''),
        'dataDir' => getenv('ASP_STUDIO_DATA_DIR') ?: ($private['dataDir'] ?? $root . '/.asp-studio-data'),
        'origin' => getenv('ASP_STUDIO_ORIGIN') ?: ($private['origin'] ?? 'https://academyofsurgicalpodiatry.co.uk'),
    ];
}
function studio_dir(string $kind): string {
    if (!in_array($kind, ['drafts','files','deliveries','security'], true)) throw new RuntimeException('Invalid store.');
    $dir = studio_config()['dataDir'] . '/' . $kind;
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) throw new StudioError(503, 'The studio could not open its private storage. Contact your administrator.');
    return $dir;
}
function studio_id(mixed $id): string {
    if (!is_string($id) || !preg_match('/^[a-f0-9]{32}$/', $id)) throw new StudioError(422, 'Choose a valid draft or file.');
    return $id;
}
function studio_read(string $kind, string $id): array {
    $path = studio_dir($kind) . '/' . studio_id($id) . '.json';
    if (!is_file($path)) throw new StudioError(404, 'This item could not be found.');
    $h=fopen($path,'r');flock($h,LOCK_SH);
    try {$value=json_decode(stream_get_contents($h),true);}finally{flock($h,LOCK_UN);fclose($h);}
    if (!is_array($value)) throw new StudioError(503, 'This item could not be opened.');
    return $value;
}
function studio_write_handle($handle, array $value): void {
    $json = json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    rewind($handle);
    if (!ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json) || !fflush($handle)) throw new StudioError(503, 'The studio could not save this item.');
}
function studio_store(string $kind, array $value): void {
    $path = studio_dir($kind) . '/' . studio_id($value['id']) . '.json';
    $handle = fopen($path, 'c+');
    if (!$handle || !flock($handle, LOCK_EX)) throw new StudioError(503, 'This item is busy. Please try again.');
    try { studio_write_handle($handle, $value); @chmod($path, 0600); } finally { flock($handle, LOCK_UN); fclose($handle); }
}
function studio_text(mixed $value, int $max, bool $required = true): string {
    if (!is_string($value) || preg_match('//u', $value) !== 1 || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $value)) throw new StudioError(422, 'Please use valid text in the newsletter fields.');
    $value = trim($value);
    if (($required && $value === '') || preg_match_all('/./us', $value) > $max) throw new StudioError(422, "Complete the required fields and keep text within $max characters.");
    return $value;
}
function studio_provider(string $method, string $path, ?array $body = null): array {
    if (!preg_match('~^/v3/(marketing/(lists|segments|contacts/exports)(/[a-zA-Z0-9_-]+)?|verified_senders|asm/groups|ips/pools|mail/(send|batch)|user/scheduled_sends)(\?[^\r\n]*)?$~', $path)) throw new RuntimeException('Unexpected provider operation.');
    $key = studio_config()['apiKey'];
    if ($key === '' || preg_match('/[\r\n]/', $key)) throw new StudioError(503, 'The sending account is not connected. Contact your administrator.');
    $headers = "Authorization: Bearer $key\r\nAccept: application/json\r\nContent-Type: application/json\r\n";
    $context = stream_context_create(['http' => ['method'=>$method,'header'=>$headers,'content'=>$body === null ? '' : json_encode($body, JSON_THROW_ON_ERROR),'timeout'=>20,'ignore_errors'=>true,'follow_location'=>0], 'ssl'=>['verify_peer'=>true,'verify_peer_name'=>true,'allow_self_signed'=>false]]);
    $raw = @file_get_contents('https://api.sendgrid.com' . $path, false, $context, 0, 4194304);
    preg_match('/^HTTP\/\S+ (\d{3})/', $http_response_header[0] ?? '', $match);
    $status = (int) ($match[1] ?? 0);
    if ($raw === false || !$status) throw new StudioError(502, 'The response from SendGrid could not be confirmed.', ['providerStatus'=>0]);
    if ($status < 200 || $status >= 300) throw new StudioError(502, "SendGrid rejected this request (HTTP $status). Contact your administrator if it continues.", ['providerStatus'=>$status]);
    if ($raw === '') return [];
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) throw new StudioError(502, 'SendGrid returned an unreadable response.', ['providerStatus'=>0]);
    return $decoded;
}
function studio_all(string $path): array {
    $rows = []; $next = $path;
    for ($page=0; $page<100; $page++) {
        $data = studio_provider('GET', $next);
        $rows = array_merge($rows, array_is_list($data) ? $data : ($data['result'] ?? $data['results'] ?? []));
        if (empty($data['_metadata']['next'])) return $rows;
        $url = parse_url($data['_metadata']['next']);
        if (($url['host'] ?? 'api.sendgrid.com') !== 'api.sendgrid.com' || ($url['path'] ?? '') !== $path) throw new StudioError(502, 'The account list could not be loaded safely.');
        $next = $path . (isset($url['query']) ? '?' . $url['query'] : '');
    }
    throw new StudioError(502, 'The account has too many pages to load.');
}
function studio_metadata(bool $fresh = false): array {
    $cachePath = studio_dir('security') . '/account.json';
    if (!$fresh && is_file($cachePath) && filemtime($cachePath) > time()-60) { $cached=json_decode(file_get_contents($cachePath), true); if(is_array($cached))return $cached; }
    $lists = studio_all('/v3/marketing/lists');
    $senders = studio_all('/v3/verified_senders');
    $optional = static function(string $path): array { try { return studio_all($path); } catch (StudioError $error) { return []; } };
    $data = [
        'lists'=>array_map(static fn($v)=>['id'=>$v['id'],'name'=>$v['name'],'count'=>$v['contact_count'] ?? null],$lists),
        'senders'=>array_values(array_map(static fn($s)=>['id'=>$s['id'],'email'=>$s['from_email'],'name'=>$s['from_name'] ?? '', 'replyTo'=>$s['reply_to'] ?? $s['from_email'], 'address'=>implode("\n",array_filter([$s['address'] ?? '', $s['address2'] ?? '',trim(($s['city'] ?? '').' '.($s['state'] ?? '').' '.($s['zip'] ?? '')),$s['country'] ?? '']))], array_filter($senders,static fn($s)=>($s['verified'] ?? false) === true))),
        'groups'=>array_map(static fn($g)=>['id'=>$g['id'],'name'=>$g['name']],$optional('/v3/asm/groups')),
        'segments'=>array_map(static fn($s)=>['id'=>$s['id'],'name'=>$s['name']],$optional('/v3/marketing/segments')),
        'ipPools'=>array_values(array_filter(array_map(static fn($p)=>$p['name'] ?? '',$optional('/v3/ips/pools')))),
    ];
    file_put_contents($cachePath, json_encode($data, JSON_THROW_ON_ERROR), LOCK_EX); @chmod($cachePath,0600);
    return $data;
}
function studio_sections(mixed $input = null): array {
    if($input !== null && !is_array($input))throw new StudioError(422,'Choose which newsletter sections to include.');
    $sections=[];
    foreach(['feature','updateOne','updateTwo','membership','community'] as $name){
        $enabled=$input[$name] ?? true;
        if(!is_bool($enabled))throw new StudioError(422,'Section choices must be ticked or unticked.');
        $sections[$name]=$enabled;
    }
    return $sections;
}
function studio_defaults(): array {
    $date = new DateTimeImmutable('now', new DateTimeZone('Europe/London'));
    $content = json_decode(file_get_contents(__DIR__.'/studio-defaults.json'),true);
    $content['issueDate'] = strtoupper($date->format('F Y'));
    $meta = studio_metadata();
    $sender = array_values(array_filter($meta['senders'],static fn($s)=>$s['email']==='info@academyofsurgicalpodiatry.co.uk'))[0] ?? ($meta['senders'][0] ?? null);
    return ['title'=>$date->format('F Y').' newsletter','subject'=>$date->format('F').' Newsletter','content'=>$content,'sections'=>studio_sections(),
        'settings'=>['listIds'=>array_column(array_filter($meta['lists'],static fn($l)=>$l['id']===studio_config()['listId']),'id'),'segmentIds'=>[], 'senderId'=>$sender['id'] ?? 0,'replyTo'=>$sender['replyTo'] ?? '', 'unsubscribe'=>'global','openTracking'=>true,'clickTracking'=>true,'personalise'=>true,'sendAt'=>'','categories'=>'newsletter','ipPool'=>''], 'attachments'=>[]];
}
function studio_validate(array $input): array {
    if(!is_array($input['content'] ?? null)||!is_array($input['settings'] ?? null))throw new StudioError(422,'Complete the newsletter content and sending settings.');
    $defaults = json_decode(file_get_contents(__DIR__.'/studio-defaults.json'),true);
    $sections=studio_sections($input['sections'] ?? null);
    $content = [];
    foreach ($defaults as $key=>$unused) {
        $enabled=true;foreach($sections as $prefix=>$include)if(str_starts_with($key,$prefix))$enabled=$include;
        $value = studio_text($input['content'][$key] ?? '', str_ends_with($key,'Body') || $key==='intro' ? 10000 : ($key==='preheader' ? 250 : 500), $enabled && !str_ends_with($key,'Secondary'));
        if ($enabled && str_ends_with($key,'Url') && (!filter_var($value,FILTER_VALIDATE_URL) || parse_url($value,PHP_URL_SCHEME)!=='https' || parse_url($value,PHP_URL_USER) || parse_url($value,PHP_URL_PASS))) throw new StudioError(422,'Button links must be full HTTPS website addresses.');
        $content[$key]=$value;
    }
    $meta=studio_metadata(); $settings=$input['settings'] ?? [];
    $senderId=(int)($settings['senderId'] ?? 0);
    if (!in_array($senderId,array_column($meta['senders'],'id'),true)) throw new StudioError(422,'Choose a verified sender.');
    $ids=static function(mixed $input,array $allowed): array { if (!is_array($input) || count($input)>50) throw new StudioError(422,'Choose valid mailing groups.'); foreach($input as $id) if(!is_string($id)||!in_array($id,$allowed,true)) throw new StudioError(422,'A selected mailing group is no longer available. Refresh the account.'); return array_values(array_unique($input)); };
    $lists=$ids($settings['listIds'] ?? [], array_column($meta['lists'],'id'));
    $segments=$ids($settings['segmentIds'] ?? [], array_column($meta['segments'],'id'));
    $unsubscribe=$settings['unsubscribe'] ?? 'global';
    if ($unsubscribe!=='global' && !in_array((int)$unsubscribe,array_column($meta['groups'],'id'),true)) throw new StudioError(422,'Choose a valid unsubscribe setting.');
    $reply=studio_text($settings['replyTo'] ?? '',160);
    if(!filter_var($reply,FILTER_VALIDATE_EMAIL)||preg_match('/[\r\n]/',$reply)) throw new StudioError(422,'Enter a valid reply-to email address.');
    $categories=array_values(array_unique(array_filter(array_map('trim',explode(',',studio_text($settings['categories'] ?? '',500,false))))));
    if(count($categories)>10) throw new StudioError(422,'Use no more than ten reporting categories.');
    foreach($categories as $category) if(strlen($category)>100||preg_match('/[\r\n]/',$category)) throw new StudioError(422,'Keep reporting categories under 100 characters.');
    $pool=$settings['ipPool'] ?? ''; if(!is_string($pool)||($pool!==''&&!in_array($pool,$meta['ipPools'],true))) throw new StudioError(422,'Choose an available IP pool.');
    $sendAt=studio_text($settings['sendAt'] ?? '',50,false);
    if($sendAt!=='') { try { $time=new DateTimeImmutable($sendAt); } catch(Throwable $e) { throw new StudioError(422,'Choose a valid scheduled date.'); } if($time->getTimestamp()<time()+60 || $time->getTimestamp()>time()+72*3600) throw new StudioError(422,'Scheduled delivery must be between one minute and 72 hours from now.'); $sendAt=$time->format(DateTimeInterface::ATOM); }
    $attachments=$input['attachments'] ?? []; if(!is_array($attachments)||count($attachments)>10) throw new StudioError(422,'Use no more than ten attachments.');
    $files=[];$total=0;
    foreach($attachments as $id)studio_id($id);
    foreach(array_unique($attachments) as $id) { $file=studio_read('files',studio_id($id));$total+=$file['size'];$files[]=$file['id']; }
    if($total>10*1024*1024)throw new StudioError(422,'Attachments must total no more than 10 MB.');
    $subject=studio_text($input['subject'] ?? '',160);
    if(preg_match('/[\r\n]/',$subject))throw new StudioError(422,'The subject must be on one line.');
    return ['title'=>studio_text($input['title'] ?? '',100),'subject'=>$subject,'content'=>$content,'sections'=>$sections,'attachments'=>$files,'settings'=>['senderId'=>$senderId,'replyTo'=>$reply,'listIds'=>$lists,'segmentIds'=>$segments,'unsubscribe'=>$unsubscribe,'personalise'=>($settings['personalise'] ?? true)===true,'openTracking'=>($settings['openTracking'] ?? false)===true,'clickTracking'=>($settings['clickTracking'] ?? false)===true,'sendAt'=>$sendAt,'categories'=>implode(', ',$categories),'ipPool'=>$pool]];
}
function studio_escape(string $text): string { return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function studio_render(array $document, bool $preview = false): array {
    $meta=studio_metadata();$sender=array_values(array_filter($meta['senders'],static fn($s)=>$s['id']===$document['settings']['senderId']))[0] ?? null;
    if(!$sender)throw new StudioError(422,'This sender is no longer available.');
    $html=file_get_contents(__DIR__.'/studio-template.html'); $values=[];
    $sections=studio_sections($document['sections'] ?? null);
    $visible=['updates'=>$sections['updateOne']||$sections['updateTwo'],'updateGap'=>$sections['updateOne']&&$sections['updateTwo']]+$sections;
    foreach($visible as $name=>$include)$html=preg_replace_callback('~<!-- ASP_SECTION:'.$name.':START -->(.*?)<!-- ASP_SECTION:'.$name.':END -->~s',static fn($m)=>$include?$m[1]:'',$html);
    if($sections['updateOne'] !== $sections['updateTwo']){
        $html=str_replace(['class="stack" width="259"','width:calc(50% - 13px)'],['class="stack" width="100%"','width:100%'],$html);
        if(!$sections['updateOne'])$html=str_replace('02 &nbsp; __updateTwoLabel__','01 &nbsp; __updateTwoLabel__',$html);
    }
    foreach($document['content'] as $key=>$value) $values['__'.$key.'__']=str_ends_with($key,'Url')||$key==='preheader' ? studio_escape($value) : nl2br(studio_escape($value),false);
    $values['__greeting__']=$preview?'Hello Alex,':'--ASP_GREETING_HTML--';
    $values['{{Sender_Name}}']=studio_escape($sender['name'] ?: 'Academy of Surgical Podiatry');
    $values['{{Sender_Address}}']=nl2br(studio_escape($sender['address']),false);
    foreach(['{{Sender_City}}','{{Sender_State}}','{{Sender_Zip}}','{{Sender_Country}}'] as $token)$values[$token]='';
    if($document['settings']['unsubscribe']==='global') {
        $html=preg_replace('~<a class="footer-link Unsubscribe--unsubscribePreferences".*?</a>\s*&nbsp;&middot;&nbsp;~s','',$html);
        $values['{{{unsubscribe}}}']='--ASP_UNSUBSCRIBE--';$values['{{{unsubscribe_preferences}}}']='--ASP_UNSUBSCRIBE--';
    } else { $values['{{{unsubscribe}}}']='<%asm_group_unsubscribe_raw_url%>'; $values['{{{unsubscribe_preferences}}}']='<%asm_preferences_raw_url%>'; }
    $html=strtr($html,$values);
    if($preview)$html=str_replace(['--ASP_UNSUBSCRIBE--','<%asm_group_unsubscribe_raw_url%>','<%asm_preferences_raw_url%>'],'#preview',$html);
    $plain=preg_replace('~<(head|style)\b[^>]*>.*?</\1>~si','',$html);
    $plain=preg_replace_callback('~<a\b[^>]*href="([^"]*)"[^>]*>(.*?)</a>~si',static fn($m)=>strip_tags($m[2]).' ('.$m[1].')',$plain);
    $plain=preg_replace('~<(br\s*/?|/p|/h[1-6]|/tr)\s*>~i',"\n",$plain);
    $plain=html_entity_decode(strip_tags($plain),ENT_QUOTES|ENT_HTML5,'UTF-8');$plain=preg_replace('/[ \t]+/',' ',$plain);$plain=preg_replace('/\n\s*\n\s*\n/',"\n\n",$plain);
    $plain=str_replace('--ASP_GREETING_HTML--','--ASP_GREETING_TEXT--',trim($plain));
    // Keep a usable provider-generated unsubscribe URL in the plain text part too.
    $plain.="\n\nUnsubscribe: ".($document['settings']['unsubscribe']==='global'?'--ASP_UNSUBSCRIBE--':'<%asm_group_unsubscribe_raw_url%>');
    return ['html'=>$html,'plain'=>$plain,'sender'=>$sender];
}
function studio_summaries(bool $deleted = false): array {
    $rows=[];
    foreach(glob(studio_dir('drafts').'/*.json') ?: [] as $file) { $d=studio_read('drafts',basename($file,'.json')); if(!empty($d['deletedAt'])===$deleted)$rows[]=['id'=>$d['id'],'title'=>$d['title'],'subject'=>$d['subject'],'updatedAt'=>$d['updatedAt'],'version'=>$d['version']]; }
    usort($rows,static fn($a,$b)=>strcmp($b['updatedAt'],$a['updatedAt']));return array_slice($rows,0,100);
}
function studio_active_draft(string $id): array {
    $draft=studio_read('drafts',$id);
    if(!empty($draft['deletedAt']))throw new StudioError(404,'This draft has been deleted. You can restore it from Deleted drafts.');
    return $draft;
}
function studio_delete_draft(array $input, bool $restore = false): array {
    if(($input['confirm'] ?? false)!==true)throw new StudioError(422,'Confirm the draft action before continuing.');
    $path=studio_dir('drafts').'/'.studio_id($input['id'] ?? null).'.json';
    if(!is_file($path))throw new StudioError(404,'Draft not found.');
    $handle=fopen($path,'r+');flock($handle,LOCK_EX);
    try {
        $draft=json_decode(stream_get_contents($handle),true);
        if(($input['version'] ?? null)!==$draft['version'])throw new StudioError(409,'This draft has changed. Reopen it before trying again.');
        if($restore)unset($draft['deletedAt']);else $draft['deletedAt']=gmdate(DATE_ATOM);
        $draft['updatedAt']=gmdate(DATE_ATOM);$draft['version']++;
        studio_write_handle($handle,$draft);
        return ['id'=>$draft['id'],'deleted'=>!$restore];
    }finally{flock($handle,LOCK_UN);fclose($handle);}
}
function studio_public_draft(array $d): array {
    $d['sections']=studio_sections($d['sections'] ?? null);
    $d['files']=array_map(static fn($id)=>array_intersect_key(studio_read('files',$id),array_flip(['id','name','size','type'])),$d['attachments']);return $d;
}
function studio_save(array $input): array {
    $value=studio_validate($input);
    if(empty($input['id'])) { $value+=['id'=>bin2hex(random_bytes(16)),'version'=>1,'updatedAt'=>gmdate(DATE_ATOM)];studio_store('drafts',$value);return studio_public_draft($value); }
    $id=studio_id($input['id']);$path=studio_dir('drafts').'/'.$id.'.json';if(!is_file($path))throw new StudioError(404,'Draft not found.');
    $handle=fopen($path,'r+');flock($handle,LOCK_EX);
    try { $current=json_decode(stream_get_contents($handle),true);if(!empty($current['deletedAt']))throw new StudioError(409,'This draft has been deleted. Restore it from Deleted drafts before editing.');if(($input['version'] ?? null)!==$current['version'])throw new StudioError(409,'A newer version of this draft exists. Reopen it before saving.');$value+=['id'=>$id,'version'=>$current['version']+1,'updatedAt'=>gmdate(DATE_ATOM)];studio_write_handle($handle,$value); }finally{flock($handle,LOCK_UN);fclose($handle);}return studio_public_draft($value);
}
function studio_upload(array $file): array {
    if(($file['error'] ?? UPLOAD_ERR_NO_FILE)!==UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'] ?? '')) throw new StudioError(422,'The attachment did not upload. Use a file smaller than 5 MB.');
    if($file['size']>5*1024*1024||$file['size']<1)throw new StudioError(422,'Each attachment must be between 1 byte and 5 MB.');
    $name=basename(str_replace('\\','/',studio_text($file['name'],180)));$extension=strtolower(pathinfo($name,PATHINFO_EXTENSION));
    $allowed=['pdf'=>'application/pdf','png'=>'image/png','jpg'=>'image/jpeg','jpeg'=>'image/jpeg','doc'=>'application/msword','docx'=>'application/vnd.openxmlformats-officedocument.wordprocessingml.document','xlsx'=>'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','pptx'=>'application/vnd.openxmlformats-officedocument.presentationml.presentation','txt'=>'text/plain'];
    if(!isset($allowed[$extension])||preg_match('/[\r\n]/',$name))throw new StudioError(422,'Use PDF, Word, Excel, PowerPoint, PNG, JPG or text attachments.');
    if(!class_exists('finfo'))throw new StudioError(503,'Attachment support is unavailable. Contact your administrator.');
    $mime=(new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $valid=$mime===$allowed[$extension] || (in_array($extension,['docx','xlsx','pptx'],true)&&in_array($mime,['application/zip','application/octet-stream'],true)) || ($extension==='doc'&&in_array($mime,['application/x-ole-storage','application/CDFV2'],true));
    if(!$valid)throw new StudioError(422,'The file contents do not match its extension.');
    $id=bin2hex(random_bytes(16));$path=studio_dir('files').'/'.$id.'.bin';if(!move_uploaded_file($file['tmp_name'],$path))throw new StudioError(503,'The attachment could not be stored.');@chmod($path,0600);
    $result=['id'=>$id,'name'=>$name,'size'=>(int)$file['size'],'type'=>$allowed[$extension],'createdAt'=>gmdate(DATE_ATOM)];studio_store('files',$result);return $result;
}
function studio_current_draft(array $input): array {
    $d=studio_active_draft(studio_id($input['id'] ?? null));if(($input['version'] ?? null)!==$d['version'])throw new StudioError(409,'Save the latest draft before continuing.');return $d;
}
function studio_prepare(array $input): array {
    $draft=studio_current_draft($input);$draft=studio_validate($draft)+array_intersect_key($draft,array_flip(['id','version','updatedAt']));
    if(!$draft['settings']['listIds']&&!$draft['settings']['segmentIds'])throw new StudioError(422,'Choose at least one mailing list or segment.');
    $lock=fopen(studio_dir('security').'/prepare-'.$draft['id'].'.lock','c+');flock($lock,LOCK_EX);
    try {
    foreach(glob(studio_dir('deliveries').'/*.json') ?: [] as $path){$existing=studio_read('deliveries',basename($path,'.json'));if($existing['draft']['id']===$draft['id'] && $existing['draft']['version']===$draft['version'])return studio_delivery_public($existing);}
    // SendGrid requires export chunks to be at least 16 MB.
    $export=studio_provider('POST','/v3/marketing/contacts/exports',['list_ids'=>$draft['settings']['listIds'],'segment_ids'=>$draft['settings']['segmentIds'],'file_type'=>'csv','max_file_size'=>16,'notifications'=>['email'=>false]]);
    if(!is_string($export['id'] ?? null)||!preg_match('/^[a-zA-Z0-9_-]{1,100}$/',$export['id']))throw new StudioError(502,'The recipient export could not be started.');
    $delivery=['id'=>bin2hex(random_bytes(16)),'draft'=>$draft,'exportId'=>$export['id'],'status'=>'preparing','accepted'=>0,'next'=>0,'count'=>0,'contacts'=>[],'token'=>bin2hex(random_bytes(24)),'createdAt'=>gmdate(DATE_ATOM),'batchId'=>null];studio_store('deliveries',$delivery);return studio_delivery_public($delivery);
    }finally{flock($lock,LOCK_UN);fclose($lock);}
}
function studio_download_export(string $url): string {
    $parts=parse_url($url);$host=strtolower($parts['host'] ?? '');
    if(($parts['scheme'] ?? '')!=='https'||isset($parts['user'])||isset($parts['pass'])||isset($parts['port'])&&$parts['port']!==443||!preg_match('/(^|\.)(amazonaws\.com|sendgrid\.net|sendgrid\.com)$/',$host))throw new StudioError(502,'The recipient export download address was not recognised.');
    $context=stream_context_create(['http'=>['timeout'=>20,'follow_location'=>0,'ignore_errors'=>true],'ssl'=>['verify_peer'=>true,'verify_peer_name'=>true]]);
    $raw=@file_get_contents($url,false,$context,0,20*1024*1024+1);
    if($raw===false||strlen($raw)>20*1024*1024||!preg_match('/^HTTP\/\S+ 200\b/',$http_response_header[0] ?? ''))throw new StudioError(502,'The recipient export could not be downloaded.');
    if(str_starts_with($raw,"\x1f\x8b")){$raw=@gzdecode($raw,20*1024*1024);if($raw===false)throw new StudioError(502,'The recipient export could not be unpacked.');}return $raw;
}
function studio_parse_contacts(string $csv): array {
    $handle=fopen('php://temp','r+');fwrite($handle,$csv);rewind($handle);$header=fgetcsv($handle,0,',','"','');
    if(!$header)throw new StudioError(502,'The recipient export was empty.');
    $header=array_map(static fn($v)=>strtolower(trim(ltrim($v,"\xEF\xBB\xBF"))),$header);$emailIndex=array_search('email',$header,true);
    if($emailIndex===false)throw new StudioError(502,'The export did not include email addresses.');$first=array_search('first_name',$header,true);$last=array_search('last_name',$header,true);$contacts=[];
    while(($row=fgetcsv($handle,0,',','"',''))!==false) { $email=strtolower(trim($row[$emailIndex] ?? ''));if(!filter_var($email,FILTER_VALIDATE_EMAIL)||preg_match('/[\r\n]/',$email))continue;$clean=static fn($v)=>preg_replace('/[\x00-\x1F\x7F]/u','',mb_fallback_cut((string)$v,100));$f=$first===false?'':$clean($row[$first] ?? '');$l=$last===false?'':$clean($row[$last] ?? '');$contacts[$email]=['email'=>$email,'firstName'=>$f,'name'=>trim($f.' '.$l)];if(count($contacts)>50000)throw new StudioError(422,'This audience exceeds the studio limit of 50,000 contacts.'); }
    fclose($handle);return array_values($contacts);
}
function mb_fallback_cut(string $value,int $max): string { preg_match('/^.{0,'.$max.'}/us',$value,$m);return $m[0] ?? ''; }
function studio_audience(array $input): array {
    $path=studio_dir('deliveries').'/'.studio_id($input['deliveryId'] ?? null).'.json';if(!is_file($path))throw new StudioError(404,'Delivery not found.');$h=fopen($path,'r+');
    if(!flock($h,LOCK_EX|LOCK_NB)){fclose($h);throw new StudioError(409,'This audience is already being prepared. Try again shortly.');}
    try {
    $delivery=json_decode(stream_get_contents($h),true);if($delivery['status']!=='preparing')return studio_delivery_public($delivery);
    $export=studio_provider('GET','/v3/marketing/contacts/exports/'.$delivery['exportId']);
    if(($export['status'] ?? '')==='pending')return studio_delivery_public($delivery);
    if(($export['status'] ?? '')!=='ready')throw new StudioError(502,'SendGrid could not prepare this audience. Please try again.');
    $contacts=[];$urls=$export['urls'] ?? [];if(!is_array($urls)||count($urls)>20)throw new StudioError(422,'The recipient export is too large.');
    foreach($urls as $url)foreach(studio_parse_contacts(studio_download_export($url)) as $person){$contacts[$person['email']]=$person;if(count($contacts)>50000)throw new StudioError(422,'This audience exceeds the studio limit of 50,000 contacts.');}
    $delivery['contacts']=array_values($contacts);$delivery['count']=count($contacts);$delivery['status']='ready';studio_write_handle($h,$delivery);return studio_delivery_public($delivery);
    }finally{flock($h,LOCK_UN);fclose($h);}
}
function studio_delivery_public(array $d): array {
    return ['id'=>$d['id'],'draftId'=>$d['draft']['id'],'title'=>$d['draft']['title'],'subject'=>$d['draft']['subject'],'status'=>!empty($d['inflight'])?'needs_review':$d['status'],'accepted'=>$d['accepted'],'count'=>$d['count'],'token'=>$d['token'],'sendAt'=>$d['draft']['settings']['sendAt'],'sample'=>array_slice($d['contacts'],0,5),'message'=>$d['message'] ?? '', 'document'=>studio_public_draft($d['draft']),'createdAt'=>$d['createdAt']];
}
function studio_deliveries(): array {
    $rows=[];foreach(glob(studio_dir('deliveries').'/*.json') ?: [] as $path){$d=studio_read('deliveries',basename($path,'.json'));$rows[]=['id'=>$d['id'],'title'=>$d['draft']['title'],'status'=>!empty($d['inflight'])?'needs_review':$d['status'],'accepted'=>$d['accepted'],'count'=>$d['count'],'createdAt'=>$d['createdAt']];}
    usort($rows,static fn($a,$b)=>strcmp($b['createdAt'],$a['createdAt']));return array_slice($rows,0,50);
}
function studio_cancel(array $input): array {
    $path=studio_dir('deliveries').'/'.studio_id($input['deliveryId'] ?? null).'.json';if(!is_file($path))throw new StudioError(404,'Delivery not found.');$h=fopen($path,'r+');flock($h,LOCK_EX);
    try {
        $d=json_decode(stream_get_contents($h),true);
        if(!is_string($input['token'] ?? null)||!hash_equals($d['token'],$input['token'])||($input['confirm'] ?? false)!==true)throw new StudioError(409,'Confirm this cancellation in the studio.');
        if($d['draft']['settings']['sendAt']==='' || !$d['batchId'] || $d['status']==='cancelled')throw new StudioError(422,'This delivery cannot be cancelled.');
        if((new DateTimeImmutable($d['draft']['settings']['sendAt']))->getTimestamp()<time()+600)throw new StudioError(422,'SendGrid requires at least ten minutes before the scheduled time to cancel.');
        studio_provider('POST','/v3/user/scheduled_sends',['batch_id'=>$d['batchId'],'status'=>'cancel']);$d['status']='cancelled';$d['inflight']=false;studio_write_handle($h,$d);return studio_delivery_public($d);
    }finally{flock($h,LOCK_UN);fclose($h);}
}
function studio_mail_payload(array $draft,array $contacts,bool $test=false,?string $batchId=null): array {
    $render=studio_render($draft);$sender=$render['sender'];
    $personalizations=[];foreach($contacts as $person){$greeting=$draft['settings']['personalise']&&$person['firstName']!==''?'Hello '.$person['firstName'].',':'Hello,';$to=['email'=>$person['email']];if($person['name']!=='')$to['name']=$person['name'];$personalizations[]=['to'=>[$to],'substitutions'=>['--ASP_GREETING_HTML--'=>studio_escape($greeting),'--ASP_GREETING_TEXT--'=>$greeting]];}
    $payload=['personalizations'=>$personalizations,'from'=>['email'=>$sender['email'],'name'=>$sender['name']],'reply_to'=>['email'=>$draft['settings']['replyTo']],'subject'=>($test?'Test — ':'').$draft['subject'],'content'=>[['type'=>'text/plain','value'=>$render['plain']],['type'=>'text/html','value'=>$render['html']]],
        'tracking_settings'=>['open_tracking'=>['enable'=>$draft['settings']['openTracking']],'click_tracking'=>['enable'=>$draft['settings']['clickTracking'],'enable_text'=>$draft['settings']['clickTracking']],'subscription_tracking'=>['enable'=>$draft['settings']['unsubscribe']==='global']]];
    if($draft['settings']['unsubscribe']==='global')$payload['tracking_settings']['subscription_tracking']['substitution_tag']='--ASP_UNSUBSCRIBE--';else $payload['asm']=['group_id'=>(int)$draft['settings']['unsubscribe']];
    if($draft['settings']['categories']!=='')$payload['categories']=array_map('trim',explode(',',$draft['settings']['categories']));
    if($draft['settings']['ipPool']!=='')$payload['ip_pool_name']=$draft['settings']['ipPool'];
    if(!$test&&$draft['settings']['sendAt']!==''){$time=(new DateTimeImmutable($draft['settings']['sendAt']))->getTimestamp();if($time<time()+30||$time>time()+72*3600)throw new StudioError(422,'Update the scheduled time before sending.');$payload['send_at']=$time;}
    if($batchId)$payload['batch_id']=$batchId;
    foreach($draft['attachments'] as $id){$file=studio_read('files',$id);$bytes=file_get_contents(studio_dir('files').'/'.$id.'.bin');if($bytes===false)throw new StudioError(503,'An attachment is missing. Re-upload it before sending.');$payload['attachments'][]=['content'=>base64_encode($bytes),'type'=>$file['type'],'filename'=>$file['name'],'disposition'=>'attachment'];}
    return $payload;
}
function studio_test(array $input): array {
    $draft=studio_current_draft($input);$emails=$input['emails'] ?? [];if(!is_array($emails)||count($emails)<1||count($emails)>5)throw new StudioError(422,'Enter one to five test email addresses.');$people=[];
    foreach(array_unique($emails) as $email){if(!is_string($email)||!filter_var($email,FILTER_VALIDATE_EMAIL)||preg_match('/[\r\n]/',$email))throw new StudioError(422,'Check the test email addresses.');$people[]=['email'=>$email,'firstName'=>'Alex','name'=>''];}
    studio_provider('POST','/v3/mail/send',studio_mail_payload($draft,$people,true));return ['accepted'=>count($people)];
}
function studio_dispatch(array $input): array {
    $id=studio_id($input['deliveryId'] ?? null);$path=studio_dir('deliveries').'/'.$id.'.json';if(!is_file($path))throw new StudioError(404,'Delivery not found.');$h=fopen($path,'r+');
    if(!flock($h,LOCK_EX|LOCK_NB)){fclose($h);throw new StudioError(409,'This delivery is already being processed.');}
    try {
        $d=json_decode(stream_get_contents($h),true);
        if(!is_string($input['token'] ?? null)||!hash_equals($d['token'],$input['token'])||($input['confirm'] ?? null)!==true||($input['expectedCount'] ?? null)!==$d['count'])throw new StudioError(409,'Review the audience again before sending.');
        if(in_array($d['status'],['accepted','scheduled'],true))return studio_delivery_public($d);
        if(!in_array($d['status'],['ready','sending','blocked'],true)||!empty($d['inflight']))throw new StudioError(409,'This delivery needs administrator review before it can continue.');
        if(!$d['count'])throw new StudioError(422,'This mailing group has no valid email addresses.');
        if(!$d['batchId']){$batch=studio_provider('POST','/v3/mail/batch');if(empty($batch['batch_id']))throw new StudioError(502,'SendGrid could not prepare a delivery batch.');$d['batchId']=$batch['batch_id'];}
        $people=array_slice($d['contacts'],$d['next'],200);$payload=studio_mail_payload($d['draft'],$people,false,$d['batchId']);
        $d['inflight']=true;$d['status']='sending';studio_write_handle($h,$d);
        try { studio_provider('POST','/v3/mail/send',$payload); }
        catch(StudioError $error) { $provider=$error->details['providerStatus'] ?? 0;$d['inflight']=!($provider>=400&&$provider<500);$d['status']=$d['inflight']?'needs_review':'blocked';$d['message']=$d['inflight']?'Delivery could not be confirmed. Ask your administrator to check SendGrid Email Activity before retrying.':$error->getMessage();studio_write_handle($h,$d);return studio_delivery_public($d); }
        $d['inflight']=false;$d['accepted']+=count($people);$d['next']+=count($people);$d['message']='';
        $d['status']=$d['next']>=$d['count']?($d['draft']['settings']['sendAt']!==''?'scheduled':'accepted'):'sending';studio_write_handle($h,$d);return studio_delivery_public($d);
    } finally {flock($h,LOCK_UN);fclose($h);}
}
