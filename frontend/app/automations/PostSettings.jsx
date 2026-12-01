'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Film, Image as ImageIcon } from 'lucide-react';
import { Switch } from '../components/ui/switch';
import CodeWords from './CodeWords';

/**
 * Every post and reel with its own automation: on/off, a description the AI uses to answer, explain
 * and guide people in the comments, and its own code words. Grouped by status so the posts that
 * need you come first.
 */
const GROUPS = [
  ['all', 'All'],
  ['needs_you', 'Needs you'],
  ['automated', 'Automated'],
  ['general', 'General settings'],
  ['off', 'Off'],
];
const STATUS = {
  needs_you: ['need', 'Needs you'],
  automated: ['auto', 'Automated'],
  general: ['', 'General settings'],
  off: ['', 'Off'],
};
const KINDS = [['all', 'Posts & reels'], ['reel', 'Reels'], ['post', 'Posts']];

function PostPanel({ post, API_BASE, showToast, onSaved }) {
  const [instructions, setInstructions] = useState(post.instructions);
  const [isSaving, setIsSaving] = useState(false);

  const save = async changes => {
    setIsSaving(true);
    const res = await fetch(`${API_BASE}/api/comments/posts/${post.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    }).catch(() => null);
    setIsSaving(false);
    const data = await res?.json().catch(() => ({}));
    if (!res?.ok) {
      showToast?.(data?.error || 'Could not save. Try again.', 'error');
      return;
    }
    showToast?.('Saved', 'success');
    onSaved();
  };

  return (
    <div className="au-panel">
      <div className="au-head">
        <b>{post.kind === 'reel' ? 'Reel' : 'Post'} automation</b>
        <label className="au-switch">
          <span>{post.mode === 'off' ? 'Off' : 'On'}</span>
          <Switch checked={post.mode !== 'off'} onCheckedChange={on => save({ mode: on ? 'auto' : 'off' })} aria-label="Automation for this post on or off" />
        </label>
      </div>
      <label className="au-label" htmlFor={`notes-${post.id}`}>About this post: what it is, price, how to get it, steps, common questions. The AI uses this to answer and guide people.</label>
      <div className="au-form">
        <textarea
          id={`notes-${post.id}`}
          maxLength={2000}
          value={instructions}
          onChange={e => setInstructions(e.target.value)}
          placeholder={'e.g. Free Lightroom preset pack. Comment PRESET to get it. Works on phone and desktop: open Lightroom > Presets > Import. Questions about the song: "Night Drive" by Mono.'}
        />
        <button type="button" className="au-add" disabled={isSaving || instructions === post.instructions} onClick={() => save({ instructions })}>
          {isSaving ? 'Saving…' : 'Save description'}
        </button>
      </div>
      <b className="au-sub">Code words for this {post.kind === 'reel' ? 'reel' : 'post'}</b>
      <CodeWords API_BASE={API_BASE} showToast={showToast} mediaId={post.id} />
    </div>
  );
}

function PostCard({ post, isOpen, onOpen }) {
  const [badgeClass, badgeLabel] = STATUS[post.status] || STATUS.general;
  return (
    <article className={`au-post${isOpen ? ' open' : ''}`}>
      {post.thumbnail ? <img src={post.thumbnail} alt="" loading="lazy" /> : <div className="au-thumb">{post.kind === 'reel' ? <Film size={28} /> : <ImageIcon size={28} />}</div>}
      <div className="au-post-body">
        <div className="au-badges">
          <span className={`au-badge ${badgeClass}`}>{badgeLabel}{post.status === 'needs_you' ? ` · ${post.needsYou}` : ''}</span>
          <span className="au-badge">{post.kind === 'reel' ? 'Reel' : 'Post'}</span>
          {post.codeWords ? <span className="au-badge">{post.codeWords} code word{post.codeWords > 1 ? 's' : ''}</span> : null}
        </div>
        <p>{post.caption || 'No caption'}</p>
        <div className="au-post-foot">
          <span className="au-muted">{post.comments ?? 0} comments · {post.handled} answered</span>
          {post.permalink ? <a href={post.permalink} target="_blank" rel="noopener noreferrer" aria-label="Open on Instagram"><ExternalLink size={14} /></a> : null}
        </div>
        <button type="button" className="au-edit" onClick={onOpen} aria-expanded={isOpen}>{isOpen ? 'Close' : 'Set up'}</button>
      </div>
    </article>
  );
}

export default function PostSettings({ API_BASE, showToast }) {
  const [data, setData] = useState(null);
  const [group, setGroup] = useState('all');
  const [kind, setKind] = useState('all');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(
    () => fetch(`${API_BASE}/api/comments/posts`).then(r => (r.ok ? r.json() : { posts: [] })).then(setData).catch(() => setData({ posts: [] })),
    [API_BASE],
  );
  useEffect(() => { load(); }, [load]);

  const posts = data?.posts || [];
  const counts = useMemo(() => Object.fromEntries(GROUPS.map(([g]) => [g, g === 'all' ? posts.length : posts.filter(p => p.status === g).length])), [posts]);
  const shown = posts.filter(p => (group === 'all' || p.status === group) && (kind === 'all' || (kind === 'reel' ? p.kind === 'reel' : p.kind !== 'reel')));
  const open = posts.find(p => p.id === openId);

  if (!data) return <p className="au-muted">Loading your posts…</p>;
  if (data.connected === false) return <p className="au-muted">Connect Instagram to see your posts and reels here.</p>;
  if (!posts.length) return <p className="au-muted">No posts found. If you have posts, reconnect Instagram so the app can read them.</p>;

  return (
    <div className="au-posts">
      <div className="au-filter" role="group" aria-label="Filter by status">
        {GROUPS.map(([g, label]) => (
          <button key={g} type="button" className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>{label} ({counts[g]})</button>
        ))}
        <span className="au-gap" />
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{label}</button>
        ))}
      </div>
      {open ? <PostPanel key={open.id} post={open} API_BASE={API_BASE} showToast={showToast} onSaved={load} /> : null}
      {!shown.length ? <p className="au-muted">Nothing here.</p> : (
        <div className="au-post-grid">
          {shown.map(p => <PostCard key={p.id} post={p} isOpen={p.id === openId} onOpen={() => setOpenId(id => (id === p.id ? null : p.id))} />)}
        </div>
      )}
    </div>
  );
}
