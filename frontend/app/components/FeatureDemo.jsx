'use client';

import './featureDemo.css';

/**
 * Looping phone demos for Settings > Features: each shows one feature in action, step by step,
 * like a short GIF (pure CSS, sharp at any size, nothing to download). Keyed by feature key.
 * With reduced motion turned on, the finished state is shown without animating.
 */
const Bubble = ({ who = 'them', step, children, small }) => (
  <div className={`ad-bubble ${who}${step ? ` ad-step s${step}` : ''}${small ? ' small' : ''}`}>{children}</div>
);

const Typing = ({ step = 2, mine }) => (
  <div className={`ad-typing ad-step s${step}${mine ? ' mine' : ''}`} aria-hidden="true"><i /><i /><i /></div>
);

const Chat = ({ who, children }) => (
  <div className="ad-chat">
    <p className="ad-dm-head">Messages · {who}</p>
    {children}
  </div>
);

function CommentRow({ user, text, step, reply }) {
  return (
    <div className={`ad-comment ad-step s${step}${reply ? ' reply' : ''}`}>
      <span className="ad-avatar" aria-hidden="true">{user[0].toUpperCase()}</span>
      <p><b>{user}</b> {text}</p>
    </div>
  );
}

function Post({ caption }) {
  return (
    <div className="ad-post">
      <div className="ad-media" aria-hidden="true"><span>▶</span></div>
      <p className="ad-caption"><b>you</b> {caption}</p>
    </div>
  );
}

const Card = ({ step, title, children, tone = '' }) => (
  <div className={`ad-card ${tone} ad-step s${step}`}>
    {title ? <b>{title}</b> : null}
    <span>{children}</span>
  </div>
);

const DEMOS = {
  antiAiHumanMimicry: () => (
    <Chat who="lucky">
      <Bubble step={1}>u up?</Bubble>
      <Typing mine />
      <Bubble who="me" step={3} small>ya</Bubble>
      <Bubble who="me" step={3} small>wbu</Bubble>
    </Chat>
  ),
  multiLanguageMirroring: () => (
    <Chat who="kyrzo">
      <Bubble step={1}>enna panra?</Bubble>
      <Bubble who="me" step={2}>summa irukken da, nee?</Bubble>
      <Bubble step={3}>¿todo bien?</Bubble>
      <Bubble who="me" step={3} small>sí, todo bien 😄</Bubble>
    </Chat>
  ),
  reelEmojiReactions: () => (
    <Chat who="kyrzo">
      <div className="ad-reel ad-step s1">
        <div className="ad-media small" aria-hidden="true"><span>▶</span></div>
        <p>POV: your mom finds the snacks 😂</p>
        <span className="ad-react ad-step s3" aria-label="reacted laughing">😂</span>
      </div>
      <Bubble step={2} small>bro 💀</Bubble>
    </Chat>
  ),
  mediaStickerVault: () => (
    <Chat who="ayra">
      <Bubble step={1}>i fell in front of my crush 😭</Bubble>
      <div className="ad-sticker ad-step s3" aria-label="a laughing sticker">🤣<small>GIF</small></div>
    </Chat>
  ),
  ragKnowledgeBase: () => (
    <Chat who="customer">
      <Bubble step={1}>how much is the biryani?</Bubble>
      <Card step={2} tone="doc" title="📄 menu.pdf">found: Chicken biryani ₹220</Card>
      <Bubble who="me" step={3}>Chicken biryani is ₹220 😊 want to order?</Bubble>
    </Chat>
  ),
  commentReplies: () => (
    <>
      <Post caption="new drop is live ✨" />
      <CommentRow user="priya" text="do u deliver to chennai?" step={1} />
      <Typing />
      <CommentRow user="you" text="Yes! we ship across India in 3–5 days 🚚" step={3} reply />
    </>
  ),
  commentCodeWords: () => (
    <>
      <Post caption='comment "GUIDE" and I’ll DM it to you' />
      <CommentRow user="arjun" text="GUIDE" step={1} />
      <CommentRow user="you" text="Sent you a DM 💌" step={2} reply />
      <div className="ad-dm ad-step s3">
        <p className="ad-dm-head">Messages · arjun</p>
        <Bubble who="me">Here’s your guide 👇<br /><u>📎 guide.pdf</u></Bubble>
      </div>
    </>
  ),
  leadExtraction: () => (
    <Chat who="new customer">
      <Bubble step={1}>Hi I’m Meena, need 2 tickets for sat. 98400 12345</Bubble>
      <Bubble who="me" step={2} small>Done, holding 2 for you 🙌</Bubble>
      <Card step={3} tone="ok" title="New lead">Meena · 98400 ••••• · 2 tickets, Saturday</Card>
    </Chat>
  ),
  bookingScheduler: () => (
    <Chat who="rahul">
      <Bubble step={1}>can i book a slot tmrw?</Bubble>
      <div className="ad-chips ad-step s2"><span>11:00</span><span className="on">2:30</span><span>5:00</span></div>
      <Card step={3} tone="ok" title="Booked ✓">Thu · 2:30 PM · Rahul</Card>
    </Chat>
  ),
  humanHandoffInbox: () => (
    <Chat who="customer">
      <Bubble step={1}>I want to talk to a real person</Bubble>
      <Card step={2} tone="warn" title="⏸ Bot paused">You were notified: they need you</Card>
      <Bubble who="me" step={3}>Hey, it’s Sam here, how can I help?</Bubble>
    </Chat>
  ),
  byoLlmCustomEndpoint: () => (
    <Chat who="lucky">
      <Card step={1} title="🧠 Your model">Ollama · llama3 · on your computer</Card>
      <Bubble step={2}>wassup</Bubble>
      <Bubble who="me" step={3}>nothing much, hbu?</Bubble>
    </Chat>
  ),
  desktopPushAlerts: () => (
    <div className="ad-desktop">
      <div className="ad-toast ad-step s1"><b>💬 lucky</b><span>sent you a voice message</span></div>
      <div className="ad-toast ad-step s2"><b>🙋 New person</b><span>@meena started a chat</span></div>
      <div className="ad-toast ad-step s3"><b>🔥 Lead</b><span>Meena wants 2 tickets</span></div>
    </div>
  ),
};

export const DEMO_KEYS = Object.keys(DEMOS);

export default function FeatureDemo({ kind, label }) {
  const Demo = DEMOS[kind];
  if (!Demo) return null;
  return (
    <div className="ad-phone" role="img" aria-label={label}>
      <div className="ad-notch" aria-hidden="true" />
      <div className="ad-screen" aria-hidden="true"><Demo /></div>
    </div>
  );
}
