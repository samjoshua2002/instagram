'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Zap, Images, KeyRound, MessageSquareText } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { enterMotion } from '../lib/motion';
import { isFeatureOn } from '../lib/workspaceFeatures';
import PageHero from '../components/PageHero';
import CodeWords from './CodeWords';
import PostSettings from './PostSettings';
import './automations.css';

/**
 * Automations: set up what happens on your posts and reels, in three tabs.
 *  - Posts & reels: each post's on/off, description for the AI, and its own code words
 *  - Code words:    words that work on every post
 *  - Comment log:   the latest comments and what the bot did
 * Switching features on or off (with a demo of each) lives in Settings > Features.
 */
const TABS = [
  ['posts', 'Posts & reels', Images],
  ['codewords', 'Code words', KeyRound],
  ['log', 'Comment log', MessageSquareText],
];

const STATUS_LABEL = { replied: 'Replied', skipped: 'Skipped', failed: 'Failed', pending: 'Working' };
const when = d => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function RecentComments({ API_BASE }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    fetch(`${API_BASE}/api/comments/recent`).then(r => (r.ok ? r.json() : { items: [] })).then(d => setItems(d.items)).catch(() => setItems([]));
  }, [API_BASE]);
  if (!items) return <p className="au-muted">Loading…</p>;
  if (!items.length) return <p className="au-muted">No comments handled yet. They show up here once comment replies or code words are on and someone comments.</p>;
  return (
    <ul className="au-recent">
      {items.map(c => (
        <li key={c._id}>
          <p><b>@{c.fromUsername || 'someone'}</b> {c.text} <span className="au-muted">· {c.mediaType === 'LIVE' ? 'Live' : (c.mediaType || 'post').toLowerCase()} · {when(c.createdAt)}</span></p>
          <p className={`au-status ${c.status}`}>
            {STATUS_LABEL[c.status] || c.status}{c.reason ? `: ${c.reason}` : ''}
            {c.publicReply ? <> · replied “{c.publicReply}”</> : null}
            {c.dm ? <> · DM {c.dmSent ? 'sent' : 'not sent'}</> : null}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function AutomationsPage() {
  const { API_BASE, showToast, workspaceFeatures, updateWorkspaceFeatures } = useApp();
  const [tab, setTab] = useState('posts');
  const repliesOn = isFeatureOn(workspaceFeatures, 'commentReplies');
  const codeWordsOn = isFeatureOn(workspaceFeatures, 'commentCodeWords');
  const turnOn = key => () => updateWorkspaceFeatures({ enabledFeatures: { [key]: true } });

  return (
    <motion.div {...enterMotion} className="page-container split-page spx-page has-hero au">
      <PageHero
        seed="page-automations"
        icon={<Zap size={96} strokeWidth={2} />}
        eyebrow="Instagram"
        title="Automations"
        desc="Set up what happens on your posts and reels: describe each one so the AI can answer and guide people, and add code words that send your link or file by DM."
      />
      <div className="au-tabs" role="tablist">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
      <section className="split-card au-tab-body" role="tabpanel">
        {tab === 'posts' && (
          <>
            <PostSettings API_BASE={API_BASE} showToast={showToast} isMasterOn={repliesOn} onTurnMasterOn={turnOn('commentReplies')} />
          </>
        )}
        {tab === 'codewords' && (
          <>
            {codeWordsOn ? (
              <p className="au-banner on">✅ Code words work on <b>every post</b>. Someone comments the word, they get your link or file by DM. For one post only, add it on that post.</p>
            ) : (
              <p className="au-banner off">⏸ Code words are <b>off</b> (switched off in Feature Store).
                <button type="button" className="au-add" onClick={turnOn('commentCodeWords')}>Turn on</button>
              </p>
            )}
            <CodeWords API_BASE={API_BASE} showToast={showToast} />
          </>
        )}
        {tab === 'log' && <RecentComments API_BASE={API_BASE} />}
      </section>
    </motion.div>
  );
}
