'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { enterMotion } from '../lib/motion';
import { isFeatureOn } from '../lib/workspaceFeatures';
import PageHero from '../components/PageHero';
import AutomationDemo from '../components/AutomationDemo';
import { Switch } from '../components/ui/switch';
import CodeWords from './CodeWords';
import PostSettings from './PostSettings';
import './automations.css';

/**
 * Automations: what the bot does on its own besides DM replies, each with a short looping demo and
 * an on/off switch. Code words (comment a word, get a link by DM) are managed here too, and the
 * latest comments show what the bot did with each.
 */
const FEATURES = [
  {
    key: 'commentReplies',
    demo: 'comment-answer',
    title: 'Comment replies',
    desc: 'Replies to comments on your posts, reels and Lives in your voice. Answers questions it knows (from your caption and saved documents) right in the comments; prices, links and anything private go to the commenter by DM. Skips spam and friends tagging friends.',
  },
  {
    key: 'commentCodeWords',
    demo: 'code-word',
    title: 'Comment code words',
    desc: 'Pick a word like LINK or GUIDE. Anyone who comments it gets your link or file (PDF, image, video) in their DMs, plus a short reply under their comment. Words set here work on every post; give a post its own words under "Your posts & reels".',
  },
  {
    key: 'reelEmojiReactions',
    demo: 'reel-reaction',
    title: 'Reel reactions',
    desc: 'When someone sends you a reel, the bot sometimes reacts with an emoji that fits it (😂 funny, 😢 sad, 😮 wild) and leaves the rest, like you would.',
  },
];

const ACTIVITY = {
  demo: 'activity',
  title: 'Chat activity',
  desc: 'Their reactions to your messages, when they read them, their edits, and which ig.me link brought them in are saved on the chat. An edit before the bot answers means it answers the new text. Always on; nothing is sent.',
};

const STATUS_LABEL = { replied: 'Replied', skipped: 'Skipped', failed: 'Failed', pending: 'Working' };
const when = d => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function FeatureCard({ feature, isOn, onToggle, children }) {
  return (
    <section className="split-card au-card">
      <AutomationDemo kind={feature.demo} label={`${feature.title} example`} />
      <div className="au-info">
        <div className="au-head">
          <h2 className="ctl-title">{feature.title}</h2>
          {onToggle ? (
            <label className="au-switch">
              <span>{isOn ? 'On' : 'Off'}</span>
              <Switch checked={isOn} onCheckedChange={onToggle} aria-label={`${feature.title} on or off`} />
            </label>
          ) : (
            <span className="au-always">Always on</span>
          )}
        </div>
        <p className="au-desc">{feature.desc}</p>
        {children}
      </div>
    </section>
  );
}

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
  const handleToggle = key => async on => {
    if (await updateWorkspaceFeatures({ enabledFeatures: { [key]: on } })) showToast?.(on ? 'Turned on' : 'Turned off', 'success');
  };

  return (
    <motion.div {...enterMotion} className="page-container split-page spx-page has-hero au">
      <PageHero
        seed="page-automations"
        icon={<Zap size={96} strokeWidth={2} />}
        eyebrow="Instagram"
        title="Automations"
        desc="What the bot does for you beyond DMs: comment replies, code words that send your link, reel reactions. Each one shows how it looks; switch on what you want."
        meta="Comments need your account connected again after this update"
      />
      <div className="au-grid">
        {FEATURES.map(f => (
          <FeatureCard key={f.key} feature={f} isOn={isFeatureOn(workspaceFeatures, f.key)} onToggle={handleToggle(f.key)}>
            {f.key === 'commentCodeWords' && <CodeWords API_BASE={API_BASE} showToast={showToast} />}
          </FeatureCard>
        ))}
        <section className="split-card">
          <h2 className="ctl-title">Your posts &amp; reels</h2>
          <p className="au-desc">Each post and reel can have its own automation: switch it off, describe it so the AI can answer and guide people, and give it its own code words. Posts the AI could not answer for show under “Needs you”.</p>
          <PostSettings API_BASE={API_BASE} showToast={showToast} />
        </section>
        <FeatureCard feature={ACTIVITY} />
        <section className="split-card au-recent-card">
          <h2 className="ctl-title">Latest comments</h2>
          <RecentComments API_BASE={API_BASE} />
        </section>
      </div>
    </motion.div>
  );
}
