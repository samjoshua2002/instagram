'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Film, Image as ImageIcon, Sparkles, X, ExternalLink } from 'lucide-react';
import { Switch } from '../components/ui/switch';
import CodeWords from './CodeWords';

/**
 * Posts & reels, kept simple:
 *  - The "Comment replies" switch in Feature Store is the main switch. On (the default): every post
 *    is answered automatically. Off: no post is answered, and this page says so.
 *  - Each post card has its own switch to turn just that post off.
 *  - Tap a post to tell the AI about it (✨ fills it from the caption) and add a code word.
 */
const FILTERS = [
  ['all', 'All'],
  ['needs_you', 'Needs you'],
  ['custom', 'Customized'],
  ['off', 'Off'],
];
const BADGE = {
  needs_you: ['need', 'Needs you'],
  custom: ['auto', 'Customized'],
  auto: ['', 'Automatic'],
  off: ['', 'Off'],
};

function Thumb({ post, small }) {
  if (post.thumbnail) return <img src={post.thumbnail} alt="" loading="lazy" className={small ? 'au-thumb-sm' : undefined} />;
  const Icon = post.kind === 'reel' ? Film : ImageIcon;
  return <div className={`au-thumb${small ? ' au-thumb-sm' : ''}`}><Icon size={small ? 18 : 28} /></div>;
}

function PostEditor({ post, API_BASE, showToast, onSaved, onClose }) {
  const [notes, setNotes] = useState(post.instructions);
  const [isSaving, setIsSaving] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);

  const handleSuggest = async () => {
    setIsSuggesting(true);
    const res = await fetch(`${API_BASE}/api/comments/posts/${post.id}/suggest`, { method: 'POST' }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    setIsSuggesting(false);
    if (!res?.ok) {
      showToast?.(data?.error || 'Could not write a suggestion. Try again.', 'error');
      return;
    }
    setNotes(data.suggestion);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const res = await fetch(`${API_BASE}/api/comments/posts/${post.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instructions: notes }),
    }).catch(() => null);
    setIsSaving(false);
    if (!res?.ok) {
      showToast?.('Could not save. Try again.', 'error');
      return;
    }
    showToast?.('Saved', 'success');
    onSaved();
  };

  return (
    <div className="au-panel">
      <div className="au-editor-head">
        <Thumb post={post} small />
        <p>{post.caption || 'No caption'}</p>
        {post.permalink ? <a href={post.permalink} target="_blank" rel="noopener noreferrer" aria-label="Open on Instagram"><ExternalLink size={15} /></a> : null}
        <button type="button" className="au-del" onClick={onClose} aria-label="Close"><X size={16} /></button>
      </div>

      <div className="au-step">
        <div className="au-step-head">
          <b>1. What should the AI know about this {post.kind === 'reel' ? 'reel' : 'post'}?</b>
          <button type="button" className="au-magic" onClick={handleSuggest} disabled={isSuggesting}>
            <Sparkles size={14} /> {isSuggesting ? 'Writing…' : 'Fill automatically'}
          </button>
        </div>
        <textarea
          className="au-notes"
          maxLength={2000}
          value={notes}
          onChange={e => setNotes(e.target.value)}
          placeholder="Tap “Fill automatically”, or write a few lines: what it is, how to get it, what people ask."
        />
        <button type="button" className="au-add" disabled={isSaving || notes === post.instructions} onClick={handleSave}>
          {isSaving ? 'Saving…' : 'Save'}
        </button>
      </div>

      <div className="au-step">
        <b>2. Send something when people comment a word <span className="au-muted">(optional)</span></b>
        <CodeWords API_BASE={API_BASE} showToast={showToast} mediaId={post.id} />
      </div>
    </div>
  );
}

function PostCard({ post, isSelected, isMasterOn, onSelect, onToggle }) {
  const [badgeClass, badgeLabel] = BADGE[post.status] || BADGE.auto;
  const isOn = isMasterOn && post.mode !== 'off';
  return (
    <article className={`au-post${isSelected ? ' open' : ''}${isOn ? '' : ' dim'}`}>
      <button type="button" className="au-post-pick" onClick={onSelect} aria-label={`Customize: ${post.caption || 'post'}`}>
        <Thumb post={post} />
      </button>
      <div className="au-post-body">
        <div className="au-post-top">
          <span className={`au-badge ${badgeClass}`}>{isMasterOn ? badgeLabel : 'Off'}{post.status === 'needs_you' && isMasterOn ? ` · ${post.needsYou}` : ''}</span>
          <Switch checked={isOn} disabled={!isMasterOn} onCheckedChange={onToggle} aria-label="Automatic replies for this post" />
        </div>
        <p>{post.caption || 'No caption'}</p>
        <span className="au-muted">{post.comments ?? 0} comments · {post.handled} answered</span>
        <button type="button" className="au-edit" onClick={onSelect}>{isSelected ? 'Close' : 'Customize'}</button>
      </div>
    </article>
  );
}

export default function PostSettings({ API_BASE, showToast, isMasterOn, onTurnMasterOn }) {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(
    () => fetch(`${API_BASE}/api/comments/posts`).then(r => (r.ok ? r.json() : { posts: [] })).then(setData).catch(() => setData({ posts: [] })),
    [API_BASE],
  );
  useEffect(() => { load(); }, [load]);

  const posts = data?.posts || [];
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([f]) => [f, f === 'all' ? posts.length : posts.filter(p => p.status === f).length])), [posts]);
  const shown = filter === 'all' ? posts : posts.filter(p => p.status === filter);
  const selected = posts.find(p => p.id === selectedId);

  const handleToggle = post => async on => {
    const res = await fetch(`${API_BASE}/api/comments/posts/${post.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: on ? 'auto' : 'off' }),
    }).catch(() => null);
    if (!res?.ok) showToast?.('Could not save. Try again.', 'error');
    load();
  };

  const banner = isMasterOn ? (
    <p className="au-banner on">✅ Replies are <b>on for all your posts</b>. Turn a single post off with its switch, or tap a post to customize it.</p>
  ) : (
    <p className="au-banner off">
      ⏸ Comment replies are <b>off for every post</b> (switched off in Feature Store).
      <button type="button" className="au-add" onClick={onTurnMasterOn}>Turn on for all posts</button>
    </p>
  );

  if (!data) return <p className="au-muted">Loading your posts…</p>;
  if (data.connected === false) return <p className="au-muted">Connect Instagram to see your posts and reels here.</p>;
  if (!posts.length) return <>{banner}<p className="au-muted">No posts found. If you have posts, reconnect Instagram so the app can read them.</p></>;

  return (
    <div className="au-posts">
      {banner}
      <div className="au-filter" role="group" aria-label="Filter posts">
        {FILTERS.map(([f, label]) => (
          <button key={f} type="button" className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{label} ({counts[f]})</button>
        ))}
      </div>
      {selected ? (
        <PostEditor key={selected.id} post={selected} API_BASE={API_BASE} showToast={showToast} onSaved={load} onClose={() => setSelectedId(null)} />
      ) : null}
      {!shown.length ? <p className="au-muted">Nothing here.</p> : (
        <div className="au-post-grid">
          {shown.map(p => (
            <PostCard
              key={p.id}
              post={p}
              isSelected={p.id === selectedId}
              isMasterOn={isMasterOn}
              onSelect={() => setSelectedId(id => (id === p.id ? null : p.id))}
              onToggle={handleToggle(p)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
