'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2, Plus, Link2, Paperclip, X } from 'lucide-react';
import { Switch } from '../components/ui/switch';

/**
 * Code words for every post (mediaId empty) or for one post or reel. Each word sends a link, a
 * file (PDF, image or MP4), or both, by DM to anyone who comments it.
 */
const EMPTY_FORM = { keyword: '', link: '', dmMessage: '', publicReply: '' };
const kb = n => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function CodeWords({ API_BASE, showToast, mediaId = '' }) {
  const [words, setWords] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [file, setFile] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const fileInput = useRef(null);
  const scope = mediaId || 'all';

  const load = useCallback(
    () => fetch(`${API_BASE}/api/comments/code-words?mediaId=${scope}`)
      .then(r => (r.ok ? r.json() : { codeWords: [] }))
      .then(d => setWords(d.codeWords))
      .catch(() => setWords([])),
    [API_BASE, scope],
  );
  useEffect(() => { load(); }, [load]);

  const call = async (url, init) => {
    const res = await fetch(url, init).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (!res?.ok) showToast?.(data?.error || 'Could not save. Try again.', 'error');
    return res?.ok ? data : null;
  };
  const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const uploadFile = (id, f) => {
    const body = new FormData();
    body.append('file', f);
    return call(`${API_BASE}/api/comments/code-words/${id}/file`, { method: 'POST', body });
  };

  const handleAdd = async e => {
    e.preventDefault();
    if (!form.link.trim() && !file) {
      showToast?.('Add a link or attach a file to send', 'error');
      return;
    }
    setIsSaving(true);
    const created = await call(`${API_BASE}/api/comments/code-words`, json('POST', { ...form, mediaId: mediaId || null }));
    const fileOk = created && file ? await uploadFile(created.codeWord._id, file) : true;
    setIsSaving(false);
    if (!created) return;
    if (fileOk) showToast?.(`Code word "${form.keyword}" added`, 'success');
    setForm(EMPTY_FORM);
    setFile(null);
    if (fileInput.current) fileInput.current.value = '';
    load();
  };
  const handleToggle = async (word, active) => {
    if (await call(`${API_BASE}/api/comments/code-words/${word._id}`, json('PATCH', { active }))) load();
  };
  const handleDelete = async word => {
    if (await call(`${API_BASE}/api/comments/code-words/${word._id}`, json('DELETE'))) load();
  };
  const handleRemoveFile = async word => {
    if (await call(`${API_BASE}/api/comments/code-words/${word._id}/file`, json('DELETE'))) load();
  };
  const field = key => ({ value: form[key], onChange: e => setForm(f => ({ ...f, [key]: e.target.value })) });

  return (
    <div className="au-words">
      <form className="au-form" onSubmit={handleAdd}>
        <input required maxLength={40} placeholder="Word people comment, e.g. GUIDE" {...field('keyword')} />
        <input type="url" placeholder="Link to send them (or attach a file below)" {...field('link')} />
        {showMore ? (
          <>
            <input maxLength={500} placeholder="DM text (default: Here’s the link 👇)" {...field('dmMessage')} />
            <input maxLength={150} placeholder="Reply under the comment (default: Sent you a DM 💌)" {...field('publicReply')} />
          </>
        ) : (
          <button type="button" className="au-more" onClick={() => setShowMore(true)}>More options: change the DM text or the comment reply</button>
        )}
        <label className="au-file">
          <Paperclip size={14} /> {file ? `${file.name} (${kb(file.size)})` : 'Attach a file: PDF, image or MP4, up to 15 MB'}
          <input ref={fileInput} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.mp4" onChange={e => setFile(e.target.files?.[0] || null)} />
        </label>
        <button type="submit" className="au-add" disabled={isSaving}><Plus size={15} /> {isSaving ? 'Adding…' : 'Add code word'}</button>
      </form>
      {!words ? <p className="au-muted">Loading…</p> : !words.length ? <p className="au-muted">No code words {mediaId ? 'for this post' : 'for all posts'} yet.</p> : (
        <ul className="au-list">
          {words.map(w => (
            <li key={w._id} className={w.active ? '' : 'off'}>
              <b className="au-kw">{w.keyword.toUpperCase()}</b>
              <span className="au-sends">
                {w.link ? <a href={w.link} target="_blank" rel="noopener noreferrer" className="au-link"><Link2 size={13} /> {w.link}</a> : null}
                {w.attachment?.key ? (
                  <span className="au-link"><Paperclip size={13} /> {w.attachment.name}
                    <button type="button" className="au-del" onClick={() => handleRemoveFile(w)} aria-label={`Remove file from ${w.keyword}`}><X size={12} /></button>
                  </span>
                ) : null}
                {!w.link && !w.attachment?.key ? <span className="au-warn">Nothing to send yet</span> : null}
              </span>
              <span className="au-uses">{w.uses} sent</span>
              <Switch checked={w.active} onCheckedChange={v => handleToggle(w, v)} aria-label={`Code word ${w.keyword} on or off`} />
              <button type="button" className="au-del" onClick={() => handleDelete(w)} aria-label={`Delete code word ${w.keyword}`}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
