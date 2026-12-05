import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, CheckCircle2, ChevronDown, Clock3, FileText, LogOut, Mail, Monitor, Paperclip, Plus, RefreshCw, Save, Send, ShieldCheck, Smartphone, Trash2, Users, X } from 'lucide-react';
import './studio.css';

let csrf = '';
async function api(action, body, query = '') {
  const form = body instanceof FormData;
  const response = await fetch(`/api/studio.php?action=${action}${query}`, {
    credentials: 'same-origin', method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'X-Studio-CSRF': csrf, ...(form ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: form ? body : JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({ message: 'The studio could not be reached. Please try again.' }));
  if (!response.ok) throw new Error(result.message || 'The request could not be completed.');
  return result;
}
const copy = value => structuredClone(value);
const size = bytes => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
const date = value => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const statusText = { preparing: 'Preparing audience', ready: 'Ready for review', sending: 'Partially submitted', accepted: 'Accepted by SendGrid', scheduled: 'Scheduled with SendGrid', cancelled: 'Cancelled', blocked: 'Submission stopped', needs_review: 'Administrator review needed' };
const localTime = value => value ? new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000).toISOString().slice(0,16) : '';

function Field({ label, help, multiline = false, value, onChange, optional = false, ...props }) {
  const id = React.useId();
  const Input = multiline ? 'textarea' : 'input';
  return <div className="field"><label htmlFor={id}>{label}{optional && <small>Optional</small>}</label><Input id={id} aria-describedby={help ? `${id}-help` : undefined} value={value ?? ''} onChange={e => onChange(e.target.value)} rows={multiline ? 4 : undefined} {...props}/>{help && <em id={`${id}-help`}>{help}</em>}</div>;
}
function Toggle({ checked, onChange, children, help }) {
  return <label className="toggle"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/><span>{children}{help && <em>{help}</em>}</span></label>;
}
function OptionalSection({ title, included, onChange, children }) {
  return <section className={`optional-section ${included ? '' : 'excluded'}`}><label className="section-checkbox"><input type="checkbox" aria-label={`Include ${title}`} checked={included} onChange={e => onChange(e.target.checked)}/></label><details className="editor-section"><summary><span>{title}</span><small>{included ? 'Included' : 'Excluded'}</small><ChevronDown size={18}/></summary><fieldset className="section-fields" disabled={!included}>{children}</fieldset></details></section>;
}
function NewsletterPreview({ html }) {
  const frame = useRef(null);
  const position = useRef({ x: 0, y: 0 });
  const detach = useRef(() => {});
  useEffect(() => () => detach.current(), []);

  function restoreScroll() {
    detach.current();
    const view = frame.current?.contentWindow;
    if (!view) return;
    try {
      view.scrollTo(position.current.x, position.current.y);
      const remember = () => { position.current = { x: view.scrollX, y: view.scrollY }; };
      // Reading back the position also handles shorter newsletters clamping at the end.
      remember();
      view.addEventListener('scroll', remember, { passive: true });
      detach.current = () => view.removeEventListener('scroll', remember);
    } catch {
      // An external link may have navigated the frame away from our own preview.
      detach.current = () => {};
    }
  }

  // Parent access preserves scroll; scripts, forms and pop-ups remain sandboxed.
  return <iframe ref={frame} title="Academy newsletter live preview" sandbox="allow-same-origin" onLoad={restoreScroll} srcDoc={html || '<p style="font-family:Arial;padding:30px">Preparing your preview…</p>'}/>;
}
function Modal({ title, children, onClose, locked = false, wide = false }) {
  const ref = useRef(null);
  useEffect(() => { const previous = document.activeElement; const dialog = ref.current; dialog?.showModal(); return () => { dialog?.close(); previous?.focus?.(); }; }, []);
  return <dialog className={`modal ${wide ? 'wide' : ''}`} ref={ref} onCancel={e => { e.preventDefault(); if (!locked) onClose(); }}><div className="modal-title"><h2>{title}</h2><button className="icon-button" disabled={locked} aria-label="Close dialog" onClick={onClose}><X size={20}/></button></div>{children}</dialog>;
}

function App() {
  const [authenticated, setAuthenticated] = useState(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [boot, setBoot] = useState(null);
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState('content');
  const [preview, setPreview] = useState('');
  const [previewKey, setPreviewKey] = useState(0);
  const [previewError, setPreviewError] = useState('');
  const [mobile, setMobile] = useState(false);
  const [modal, setModal] = useState(null);
  const [testEmails, setTestEmails] = useState('');
  const [delivery, setDelivery] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const fileRef = useRef(null);
  const saveRef = useRef(null);

  useEffect(() => { api('session').then(session => { csrf = session.csrf; setAuthenticated(session.authenticated); }).catch(e => setError(e.message)); }, []);
  useEffect(() => { if (authenticated) load().catch(e => setError(e.message)); }, [authenticated]);
  useEffect(() => {
    if (!draft || !authenticated) return;
    let active = true;
    const timer = setTimeout(() => api('preview', draft).then(result => { if (active) { setPreview(result.html); setPreviewError(''); } }).catch(e => { if (active) setPreviewError(e.message); }), 500);
    return () => { active = false; clearTimeout(timer); };
  }, [draft, authenticated]);
  useEffect(() => {
    const prevent = e => { if (dirty || busy === 'sending') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', prevent); return () => window.removeEventListener('beforeunload', prevent);
  }, [dirty, busy]);
  useEffect(() => {
    const save = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && authenticated) { e.preventDefault(); saveRef.current?.click(); } };
    window.addEventListener('keydown', save); return () => window.removeEventListener('keydown', save);
  }, [authenticated]);
  useEffect(() => {
    if (!delivery) return;
    const { id, title, status, accepted, count, createdAt } = delivery;
    setBoot(current => current ? { ...current, deliveries: [{ id, title, status, accepted, count, createdAt }, ...current.deliveries.filter(d => d.id !== id)].slice(0,50) } : current);
  }, [delivery]);

  async function load(refresh = false) {
    const result = await api('boot', undefined, refresh ? '&refresh=1' : '');
    setBoot(result); setDraft(current => current || copy(result.defaults));
    return result;
  }
  async function run(label, fn) {
    setBusy(label); setError(''); setNotice('');
    try { return await fn(); } catch (e) { setError(e.message); return null; } finally { setBusy(''); }
  }
  function edit(key, value, area) {
    setDraft(current => area ? { ...current, [area]: { ...current[area], [key]: value } } : { ...current, [key]: value });
    setDirty(true); setNotice('');
  }
  async function persist() {
    if (draft.id && !dirty) return draft;
    const saved = await api('save', draft); setDraft(saved); setDirty(false);
    setBoot(current => ({ ...current, drafts: [{ id: saved.id, title: saved.title, subject: saved.subject, version: saved.version, updatedAt: saved.updatedAt }, ...current.drafts.filter(d => d.id !== saved.id)] }));
    return saved;
  }
  function maySwitch() { return !dirty || window.confirm('You have unsaved changes. Leave this draft without saving?'); }
  async function openDraft(id) {
    if (!maySwitch()) return;
    await run('opening', async () => { setDraft(await api('draft', undefined, `&id=${id}`)); setPreviewKey(key => key + 1); setDirty(false); setDelivery(null); setTab('content'); });
  }
  async function newDraft() {
    if (!maySwitch()) return;
    await run('creating', async () => { const result = await load(); setDraft(copy(result.defaults)); setPreviewKey(key => key + 1); setDirty(false); setDelivery(null); setTab('content'); });
  }
  async function deleteDraft() {
    await run('deleting', async () => {
      await api('delete', { id: draft.id, version: draft.version, confirm: true });
      setDirty(false); setDelivery(null); setTab('content'); setModal(null);
      const result = await load();
      setDraft(copy(result.defaults)); setPreviewKey(key => key + 1);
      setNotice('Draft deleted. You can restore it from Deleted drafts.');
    });
  }
  async function restoreDraft(item) {
    await run('restoring', async () => {
      await api('restore', { id: item.id, version: item.version, confirm: true });
      await load(); setNotice('Draft restored to your saved drafts.');
    });
  }
  async function upload(files) {
    await run('uploading', async () => {
      const attached = [...(draft.files || [])];
      for (const file of files) {
        if (attached.length >= 10 || file.size > 5 * 1048576 || attached.reduce((sum, f) => sum + f.size, 0) + file.size > 10 * 1048576) throw new Error('Use up to 10 attachments: 5 MB per file and 10 MB in total.');
        const form = new FormData(); form.append('file', file); attached.push(await api('upload', form));
        setDraft(current => ({ ...current, attachments: attached.map(f => f.id), files: [...attached] })); setDirty(true);
      }
    });
    if (fileRef.current) fileRef.current.value = '';
  }
  async function prepare() {
    await run('preparing', async () => {
      const saved = await persist();
      const result = await api('prepare', { id: saved.id, version: saved.version });
      setDelivery(result); setConfirmed(false); setTab('review'); await load();
    });
  }
  async function audience() {
    await run('audience', async () => { const result = await api('audience', { deliveryId: delivery.id }); setDelivery(result); if (result.status === 'preparing') setNotice('SendGrid is still preparing the audience. Check again in a few seconds.'); });
  }
  useEffect(() => {
    if (tab !== 'review' || delivery?.status !== 'preparing' || busy || error) return;
    const timer = setTimeout(() => audience(), 2500);
    return () => clearTimeout(timer);
  }, [tab, delivery, busy, error]);
  async function dispatch() {
    setModal(null); setConfirmed(false);
    await run('sending', async () => {
      let result = delivery;
      do {
        result = await api('dispatch', { deliveryId: result.id, token: result.token, expectedCount: result.count, confirm: true });
        setDelivery(result);
      } while (result.status === 'sending');
      await load();
    });
  }
  async function history(id) {
    if (!maySwitch()) return;
    await run('opening', async () => { const result = await api('delivery', undefined, `&id=${id}`); setDelivery(result); setDraft(copy(result.document)); setDirty(false); setConfirmed(false); setTab('review'); });
  }
  const meta = boot?.meta;
  const content = draft?.content;
  const settings = draft?.settings;
  const field = (key, label, multiline = false, help) => <Field key={key} label={label} multiline={multiline} help={help} value={content[key]} onChange={value => edit(key, value, 'content')} maxLength={key.endsWith('Body') || key === 'intro' ? 10000 : key === 'preheader' ? 250 : 500}/>;
  function section(prefix, title) {
    return <OptionalSection title={title} included={draft.sections?.[prefix] !== false} onChange={v => edit(prefix,v,'sections')}>{field(`${prefix}Label`, 'Section label')}{field(`${prefix}Title`, 'Heading', true)}{field(`${prefix}Body`, 'Main text', true)}<div className="field-pair">{field(`${prefix}Button`, 'Button text')}{field(`${prefix}Url`, 'Button link')}</div></OptionalSection>;
  }
  function membershipSection() {
    return <OptionalSection title="Membership" included={draft.sections?.membership !== false} onChange={v => edit('membership',v,'sections')}>{field('membershipTitle','Membership heading')}<p className="hint">Untick this section to omit the membership pathways. The standards statement stays in the email footer.</p></OptionalSection>;
  }
  const lists = (key, items) => items.map(item => <label className="audience-item" key={item.id}><input type="checkbox" checked={settings[key].includes(item.id)} onChange={e => edit(key, e.target.checked ? [...settings[key], item.id] : settings[key].filter(id => id !== item.id), 'settings')}/><span>{item.name}</span>{item.count !== null && item.count !== undefined && <small>{item.count.toLocaleString()} contacts</small>}</label>);

  if (authenticated === null) return <div className="loading"><Mail size={28}/><p>{error || 'Opening Newsletter Studio…'}</p>{error && <button onClick={() => location.reload()}>Try again</button>}</div>;
  if (!authenticated) return <main className="login-page"><div className="login-intro"><span className="eyebrow">ACADEMY OF SURGICAL PODIATRY</span><h1>Knowledge shared.<br/><span>Connections made.</span></h1><p>Your space to write, review and send the Academy Brief.</p><span className="login-foot">EDUCATION &nbsp; / &nbsp; RESEARCH &nbsp; / &nbsp; EXCELLENCE</span></div><form className="login-card" onSubmit={e => { e.preventDefault(); run('login', async () => { const result = await api('login', { password }); csrf = result.csrf; setPassword(''); setAuthenticated(true); }); }}><img src="/images/academy-logo.png" alt="Academy of Surgical Podiatry"/><span className="eyebrow">NEWSLETTER STUDIO</span><h2>Welcome back.</h2><p>Sign in to create your next newsletter.</p><Field label="Studio password" type="password" value={password} onChange={setPassword} autoComplete="current-password" required disabled={!!busy}/>{error && <div className="alert error" role="alert">{error}</div>}<button className="primary full" disabled={!!busy}>{busy ? 'Signing in…' : 'Sign in'}<ArrowRight size={18}/></button><div className="secure-note"><ShieldCheck size={15}/> Private access for the Academy team</div></form></main>;
  if (!draft || !meta) return <div className="loading"><Mail size={28}/><p>{error || 'Connecting to your sending account…'}</p>{error && <button onClick={() => run('loading', () => load(true))}>Try again</button>}</div>;
  const currentDelivery = delivery?.document;
  const deliverySender = currentDelivery && meta.senders.find(s => s.id === currentDelivery.settings.senderId);
  const actionable = delivery && ['ready','sending','blocked'].includes(delivery.status) && delivery.count > 0;

  return <div className="studio-shell">
    <aside className="sidebar"><a href="/studio/" className="studio-brand" aria-label="Newsletter Studio home"><img src="/images/academy-logo.png" alt="Academy of Surgical Podiatry"/></a><div className="sidebar-heading"><Mail size={17}/><span>Newsletter Studio</span></div><button className="new-draft" onClick={newDraft} disabled={!!busy}><Plus size={18}/>New newsletter</button><div className="side-label">YOUR DRAFTS <span>{boot.drafts.length}</span></div><nav aria-label="Saved newsletters" className="draft-list">{boot.drafts.length ? boot.drafts.map(d => <button className={d.id === draft.id ? 'selected' : ''} key={d.id} onClick={() => openDraft(d.id)} disabled={!!busy}><FileText size={16}/><span>{d.title}<small>{date(d.updatedAt)}</small></span></button>) : <p className="side-empty">Your saved drafts will appear here.</p>}</nav>{boot.deliveries.length > 0 && <><div className="side-label">RECENT DELIVERIES</div><nav aria-label="Recent deliveries" className="delivery-list">{boot.deliveries.slice(0,8).map(d => <button key={d.id} onClick={() => history(d.id)} disabled={!!busy}><Send size={15}/><span>{d.title}<small>{statusText[d.status]}</small></span></button>)}</nav></>}<div className="sidebar-bottom"><span><span className="connected-dot"/> Connected to SendGrid</span><button disabled={!!busy} onClick={() => { setError(''); setModal('trash'); }}><Trash2 size={15}/>Deleted drafts{boot.trash?.length > 0 && ` (${boot.trash.length})`}</button><button onClick={() => { if (maySwitch()) run('logout', async () => { await api('logout', {}); setAuthenticated(false); setDraft(null); setBoot(null); setDirty(false); const session = await api('session'); csrf = session.csrf; }); }} disabled={!!busy}><LogOut size={15}/>Sign out</button></div></aside>
    <main className="workspace"><header className="workspace-header"><div><div className="eyebrow">THE ACADEMY BRIEF</div><h1>Create something worth opening.</h1><p>Write your message. Keep the Academy’s signature style.</p></div><div className="header-actions"><span className={`save-state ${dirty ? 'unsaved' : ''}`}>{dirty ? 'Unsaved changes' : draft.id ? 'All changes saved' : 'New draft'}</span><div className="draft-action-buttons">{draft.id && tab !== 'review' && <button className="icon-button delete-draft-button" aria-label="Delete draft" title="Delete draft" disabled={!!busy} onClick={() => { setError(''); setModal('delete'); }}><Trash2 size={17}/></button>}<button ref={saveRef} disabled={!!busy} onClick={() => run('saving', async () => { await persist(); setNotice('Draft saved.'); })}><Save size={17}/>{busy === 'saving' ? 'Saving…' : 'Save draft'}</button></div></div></header>
      <div className="mobile-library"><label>Open a saved draft<select value={boot.drafts.some(d => d.id === draft.id) ? draft.id : ''} disabled={!!busy} onChange={e => e.target.value && openDraft(e.target.value)}><option value="">Choose a draft</option>{boot.drafts.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}</select></label>{boot.deliveries.length > 0 && <label>Recent deliveries<select value={delivery?.id || ''} disabled={!!busy} onChange={e => e.target.value && history(e.target.value)}><option value="">Choose a delivery</option>{boot.deliveries.map(d => <option key={d.id} value={d.id}>{d.title} · {statusText[d.status]}</option>)}</select></label>}</div>
      <div className="workspace-body">{error && <div className="alert error" role="alert">{error}<button className="icon-button" onClick={() => setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}{notice && <div className="alert success" role="status">{notice}</div>}
        <div className="editor-toolbar"><nav className="tabs" aria-label="Newsletter steps">{[['content','01','Content'],['delivery','02','Delivery'],['review','03','Review & send']].map(([key,num,label]) => <button key={key} aria-current={tab === key ? 'step' : undefined} className={tab === key ? 'active' : ''} disabled={!!busy} onClick={() => { if (key === 'review' && (dirty || !delivery)) prepare(); else setTab(key); }}><span>{num}</span>{label}</button>)}</nav><span className="template-note"><ShieldCheck size={15}/>Academy template</span></div>
        {tab !== 'review' ? <div className="editor-grid"><fieldset className="editor-pane" disabled={!!busy}>
          {tab === 'content' ? <><div className="pane-heading"><span className="eyebrow">MAKE IT YOURS</span><h2>The words are yours.<br/>The design is taken care of.</h2><p>Edit the fields below and see your newsletter take shape.</p></div><div className="section-fields basics"><Field label="Draft name" help="For your team only. Recipients won’t see this." value={draft.title} onChange={v => edit('title', v)} maxLength={100}/><Field label="Email subject" help="New newsletters start with the current month. You can change it here." value={draft.subject} onChange={v => edit('subject', v)} maxLength={160}/>{field('preheader','Inbox preview text',false,'The short line shown beside the subject in most inboxes.')}</div><details className="editor-section" open><summary><span>Introduction</span><ChevronDown size={18}/></summary><div className="section-fields">{field('issueDate','Issue date')}{field('headline','Main headline')}{field('headlineSecondary','Second headline line')}{field('intro','Main body',true)}<Toggle checked={settings.personalise} onChange={v => edit('personalise',v,'settings')} help="Use Hello [first name] when available, or Hello otherwise.">Personalise the greeting</Toggle></div></details>{section('feature','Featured story')}{section('updateOne','Education update')}{section('updateTwo','Research update')}{membershipSection()}{section('community','Community & closing')}
            <section className="attachments"><div className="section-title"><Paperclip size={18}/><h3>Attachments</h3><span>{draft.attachments.length}/10</span></div><p>Files are attached to the email itself.</p><input ref={fileRef} type="file" multiple accept=".pdf,.doc,.docx,.xlsx,.pptx,.txt,.png,.jpg,.jpeg" className="file-input" aria-label="Choose newsletter attachments" onChange={e => upload([...e.target.files])}/><button className="upload-button" onClick={() => fileRef.current?.click()}><Plus size={18}/>{busy === 'uploading' ? 'Uploading…' : 'Add files'}</button><small>PDF, Office, images or text · 5 MB per file · 10 MB total</small>{(draft.files || []).map(f => <div className="file-chip" key={f.id}><FileText size={18}/><span>{f.name}<small>{size(f.size)}</small></span><button className="icon-button" aria-label={`Remove ${f.name}`} onClick={() => { setDraft(d => ({ ...d, attachments: d.attachments.filter(id => id !== f.id), files: d.files.filter(x => x.id !== f.id) })); setDirty(true); }}><Trash2 size={16}/></button></div>)}</section><div className="pane-footer"><span>Happy with your message?</span><button className="primary" onClick={() => setTab('delivery')}>Delivery settings<ArrowRight size={17}/></button></div></> : <>
            <div className="pane-heading"><span className="eyebrow">FIND YOUR AUDIENCE</span><h2>Good news.<br/>The right people.</h2><p>Choose who receives this issue and how it is sent.</p></div><section className="section-fields"><div className="section-title"><Users size={19}/><h3>Mailing lists</h3></div><p className="hint">Choose one or more lists. Duplicate addresses are combined before sending. Only select audiences with permission to receive newsletters.</p>{meta.lists.length ? lists('listIds',meta.lists) : <div className="alert">No mailing lists were found in this account.</div>}{meta.segments.length > 0 && <details className="simple-details"><summary>Choose saved segments</summary><div>{lists('segmentIds',meta.segments)}</div></details>}<button className="text-button" onClick={() => run('refreshing', async () => { await load(true); setNotice('Mailing groups refreshed.'); })}><RefreshCw size={14}/>Refresh account</button></section><section className="section-fields divided"><h3>Sender & replies</h3><label className="field"><span>From sender</span><select value={settings.senderId} onChange={e => { const sender = meta.senders.find(s => s.id === Number(e.target.value)); setDraft(d => ({ ...d, settings: { ...d.settings, senderId: sender.id, replyTo: sender.replyTo } })); setDirty(true); }}>{meta.senders.map(s => <option value={s.id} key={s.id}>{s.name} &lt;{s.email}&gt;</option>)}</select><em>Verified sender identities from your SendGrid account.</em></label><Field label="Reply-to address" type="email" value={settings.replyTo} onChange={v => edit('replyTo',v,'settings')}/><label className="field"><span>Unsubscribe handling</span><select value={settings.unsubscribe} onChange={e => edit('unsubscribe',e.target.value,'settings')}><option value="global">Global unsubscribe</option>{meta.groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select><em>Every email includes a working unsubscribe link. Existing SendGrid suppressions are respected.</em></label></section><section className="section-fields divided"><h3>When to send</h3><label className="audience-item"><input type="radio" name="timing" checked={!settings.sendAt} onChange={() => edit('sendAt','','settings')}/><span>Send after final confirmation</span></label><label className="audience-item"><input type="radio" name="timing" checked={!!settings.sendAt} onChange={() => edit('sendAt', new Date(Date.now()+3600000).toISOString(),'settings')}/><span>Schedule for later</span><Clock3 size={16}/></label>{settings.sendAt && <Field label="Scheduled date & time" type="datetime-local" value={localTime(settings.sendAt)} onChange={v => { if (v && !Number.isNaN(new Date(v).getTime())) edit('sendAt',new Date(v).toISOString(),'settings'); }} help={`Up to 72 hours ahead. Times are in ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`}/>}</section><section className="section-fields divided"><h3>Reporting preferences</h3><Toggle checked={settings.openTracking} onChange={v => edit('openTracking',v,'settings')}>Track email opens</Toggle><Toggle checked={settings.clickTracking} onChange={v => edit('clickTracking',v,'settings')}>Track link clicks</Toggle><p className="hint">Tracking is optional. Delivery activity is available in SendGrid Email Activity.</p><details className="simple-details"><summary>Advanced sending settings</summary><div><Field label="Reporting categories" value={settings.categories} onChange={v => edit('categories',v,'settings')} help="Separate with commas. Up to 10 categories; avoid personal information." optional/>{meta.ipPools.length > 0 && <label className="field"><span>IP pool</span><select value={settings.ipPool} onChange={e => edit('ipPool',e.target.value,'settings')}><option value="">Account default</option>{meta.ipPools.map(p => <option key={p}>{p}</option>)}</select></label>}</div></details></section><div className="pane-footer"><button onClick={() => setTab('content')}>Back to content</button><button className="primary" onClick={prepare}>Review newsletter<ArrowRight size={17}/></button></div></>}
        </fieldset><section className="preview-pane" aria-label="Newsletter preview"><div className="preview-toolbar"><span><span className="live-dot"/>LIVE PREVIEW</span><div className="preview-switch"><button className={!mobile ? 'chosen' : ''} onClick={() => setMobile(false)} aria-label="Desktop preview" aria-pressed={!mobile}><Monitor size={17}/></button><button className={mobile ? 'chosen' : ''} onClick={() => setMobile(true)} aria-label="Mobile preview" aria-pressed={mobile}><Smartphone size={17}/></button></div></div><div className="inbox-preview"><span>Subject</span><strong>{draft.subject || 'Your newsletter subject'}</strong><p>{content.preheader}</p></div>{previewError && <div className="preview-warning" role="status">Preview paused: {previewError}</div>}<div className={`preview-stage ${mobile ? 'mobile' : ''}`}><NewsletterPreview key={previewKey} html={preview}/></div><div className="preview-foot"><span>Preview greeting: Alex · Email appearance varies by inbox.</span><button disabled={!!busy} onClick={() => { setModal('test'); setError(''); }}>Send a test<Mail size={15}/></button></div></section></div> : <section className="review-pane"><div className="review-heading"><span className="eyebrow">ONE LAST LOOK</span><h2>{delivery?.status === 'accepted' ? 'Your newsletter is on its way.' : delivery?.status === 'scheduled' ? 'Your newsletter is scheduled.' : 'A little review. A lasting impression.'}</h2><p>{delivery?.status === 'accepted' || delivery?.status === 'scheduled' ? 'SendGrid has accepted the messages. Check Email Activity for delivery results.' : 'Check the message, audience and files before you confirm delivery.'}</p></div>{delivery && <><div className={`delivery-status ${['accepted','scheduled'].includes(delivery.status) ? 'complete' : ''}`} role="status"><CheckCircle2 size={22}/><div><strong>{statusText[delivery.status]}</strong><span>{delivery.accepted.toLocaleString()} of {delivery.count.toLocaleString()} messages accepted by SendGrid</span></div></div>{delivery.message && <div className="alert error">{delivery.message}</div>}{delivery.status === 'needs_review' && <div className="alert error">A previous submission could not be confirmed. Ask your administrator to check SendGrid Email Activity before attempting another delivery.</div>}{delivery.status === 'preparing' ? <div className="audience-loading"><RefreshCw size={24} className="spin"/><h3>Preparing your mailing audience</h3><p>SendGrid is exporting the selected lists. This can take a few minutes.</p><button onClick={audience} disabled={!!busy}>{busy ? 'Checking…' : 'Check again'}</button></div> : <><div className="review-cards"><div><span>EMAIL SUBJECT</span><h3>{delivery.subject}</h3><p>From: {deliverySender?.name}<br/>{deliverySender?.email}</p><p>Replies: {currentDelivery.settings.replyTo}</p></div><div><span>RECIPIENTS</span><h3>{delivery.count.toLocaleString()} unique addresses</h3><p>{[...currentDelivery.settings.listIds.map(id => meta.lists.find(l => l.id === id)?.name || 'Mailing list'), ...currentDelivery.settings.segmentIds.map(id => meta.segments.find(s => s.id === id)?.name || 'Saved segment')].join(', ')}</p><small>SendGrid will also apply its suppression and unsubscribe rules.</small></div><div><span>DELIVERY</span><h3>{delivery.sendAt ? date(delivery.sendAt) : 'After confirmation'}</h3><p>{currentDelivery.settings.unsubscribe === 'global' ? 'Global unsubscribe' : meta.groups.find(g => g.id === Number(currentDelivery.settings.unsubscribe))?.name || 'Unsubscribe group'}</p><small>Open tracking {currentDelivery.settings.openTracking ? 'on' : 'off'} · Click tracking {currentDelivery.settings.clickTracking ? 'on' : 'off'}</small></div><div><span>ATTACHMENTS</span><h3>{currentDelivery.files.length ? `${currentDelivery.files.length} attached ${currentDelivery.files.length === 1 ? 'file' : 'files'}` : 'No attachments'}</h3>{currentDelivery.files.map(f => <p className="review-file" key={f.id}><Paperclip size={14}/>{f.name}<small>{size(f.size)}</small></p>)}</div></div>{delivery.sample.length > 0 && <details className="sample"><summary>View a sample of this audience</summary><ul>{delivery.sample.map(p => <li key={p.email}><span>{p.name || 'Subscriber'}</span><span>{p.email}</span></li>)}</ul></details>}{delivery.count === 0 && <div className="alert">This audience has no valid email addresses. Choose another mailing group.</div>}<div className="review-actions"><button disabled={!!busy} onClick={() => { setTab('content'); setDelivery(null); }}>Edit newsletter</button><button disabled={!!busy} onClick={() => setModal('test')}><Mail size={16}/>Send a test</button>{actionable && <button className="primary" disabled={!!busy} onClick={() => { setConfirmed(false); setModal('send'); }}><Send size={16}/>{delivery.accepted ? 'Continue remaining messages' : delivery.sendAt ? 'Confirm scheduled send' : 'Confirm & send'}</button>}{delivery.sendAt && delivery.accepted > 0 && delivery.status !== 'cancelled' && <button disabled={!!busy || new Date(delivery.sendAt).getTime() < Date.now()+600000} onClick={() => setModal('cancel')}>Cancel scheduled delivery</button>}</div>{busy === 'sending' && <p className="hint" role="status">Submitting messages to SendGrid. Keep this page open. Progress is saved after each batch.</p>}</>}</>}</section>}
      </div><footer className="workspace-footer"><span>ACADEMY OF SURGICAL PODIATRY</span><span>Education. Research. Professional development.</span></footer>
    </main>
    {modal === 'delete' && <Modal title="Delete this draft?" locked={!!busy} onClose={() => setModal(null)}><p><strong>{draft.title}</strong></p><p>This removes the draft from your saved list. You can restore it later from Deleted drafts.</p>{dirty && <p>Any unsaved changes to this draft will also be discarded.</p>}<p>Scheduled newsletters and delivery history are kept. Deleting a draft does not cancel a scheduled send.</p>{error && <div className="alert error" role="alert">{error}</div>}<div className="modal-actions"><button disabled={!!busy} onClick={() => setModal(null)}>Keep draft</button><button className="danger" disabled={!!busy} onClick={deleteDraft}><Trash2 size={16}/>{busy ? 'Deleting…' : 'Delete draft'}</button></div></Modal>}
    {modal === 'trash' && <Modal title="Deleted drafts" locked={!!busy} onClose={() => setModal(null)}>{error && <div className="alert error" role="alert">{error}</div>}{boot.trash?.length ? <><p>Restore a draft to edit it again.</p><ul className="trash-list">{boot.trash.map(item => <li key={item.id}><span>{item.title}<small>{date(item.updatedAt)}</small></span><button disabled={!!busy} onClick={() => restoreDraft(item)}>Restore</button></li>)}</ul></> : <p>No deleted drafts.</p>}<div className="modal-actions"><button disabled={!!busy} onClick={() => setModal(null)}>Close</button></div></Modal>}
    {modal === 'test' && <Modal title="Send a test email" locked={!!busy} onClose={() => setModal(null)}><p>Check the layout and attachments in a real inbox. This sends only to the addresses you enter below.</p><form onSubmit={e => { e.preventDefault(); run('testing', async () => { const saved = await persist(); const result = await api('test', { id: saved.id, version: saved.version, emails: testEmails.split(',').map(s => s.trim()).filter(Boolean) }); setModal(null); setNotice(`Test accepted by SendGrid for ${result.accepted} ${result.accepted === 1 ? 'address' : 'addresses'}. Check the inbox and junk folder.`); }); }}><Field label="Test email addresses" value={testEmails} onChange={setTestEmails} help="Up to five addresses, separated by commas." required disabled={!!busy}/>{error && <div className="alert error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" disabled={!!busy} onClick={() => setModal(null)}>Cancel</button><button className="primary" disabled={!!busy}><Mail size={16}/>{busy ? 'Sending test…' : 'Send test email'}</button></div></form></Modal>}
    {modal === 'send' && <Modal title={delivery.sendAt ? 'Confirm scheduled delivery' : 'Ready to send?'} onClose={() => setModal(null)}><p><strong>{delivery.subject}</strong></p><p>{delivery.accepted ? `${delivery.count-delivery.accepted} remaining messages` : `${delivery.count.toLocaleString()} messages`} will be submitted to SendGrid{delivery.sendAt ? ` for ${date(delivery.sendAt)}` : ' for immediate delivery'}.</p><Toggle checked={confirmed} onChange={setConfirmed}>I have reviewed the content, attachments and mailing audience.</Toggle><div className="modal-actions"><button onClick={() => setModal(null)}>Back to review</button><button className="primary" disabled={!confirmed} onClick={dispatch}><Send size={16}/>{delivery.sendAt ? 'Schedule newsletter' : 'Send newsletter'}</button></div></Modal>}
    {modal === 'cancel' && <Modal title="Cancel scheduled delivery?" locked={!!busy} onClose={() => setModal(null)}><p>This asks SendGrid to cancel the messages in this scheduled delivery. Cancellation must be at least ten minutes before the scheduled time.</p>{error && <div className="alert error">{error}</div>}<div className="modal-actions"><button disabled={!!busy} onClick={() => setModal(null)}>Keep scheduled</button><button disabled={!!busy} className="primary" onClick={() => run('cancelling', async () => { setDelivery(await api('cancel',{ deliveryId: delivery.id, token: delivery.token, confirm: true })); await load(); setModal(null); })}>{busy ? 'Cancelling…' : 'Cancel delivery'}</button></div></Modal>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
