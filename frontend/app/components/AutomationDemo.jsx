'use client';

/**
 * Looping phone demos for the Automations page: each shows one feature in action, step by step,
 * like a short GIF (pure CSS animation, so it is sharp at any size and needs no download).
 * With reduced motion turned on, the finished state is shown without animating.
 */
const Bubble = ({ who = 'them', step, children, small }) => (
  <div className={`ad-bubble ${who} ad-step s${step}${small ? ' small' : ''}`}>{children}</div>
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

const DEMOS = {
  'comment-answer': () => (
    <>
      <Post caption="new drop is live ✨" />
      <CommentRow user="priya" text="do u deliver to chennai?" step={1} />
      <div className="ad-typing ad-step s2" aria-hidden="true"><i /><i /><i /></div>
      <CommentRow user="you" text="Yes! we ship across India in 3–5 days 🚚" step={3} reply />
    </>
  ),
  'code-word': () => (
    <>
      <Post caption='comment "LINK" and I’ll DM it to you' />
      <CommentRow user="arjun" text="LINK" step={1} />
      <CommentRow user="you" text="Sent you a DM 💌" step={2} reply />
      <div className="ad-dm ad-step s3">
        <p className="ad-dm-head">Messages · arjun</p>
        <Bubble who="me" step={3}>Here’s the link 👇<br /><u>yourshop.com/summer</u></Bubble>
      </div>
    </>
  ),
  'reel-reaction': () => (
    <div className="ad-chat">
      <p className="ad-dm-head">Messages · kyrzo</p>
      <div className="ad-reel ad-step s1">
        <div className="ad-media small" aria-hidden="true"><span>▶</span></div>
        <p>POV: your mom finds the snacks 😂</p>
        <span className="ad-react ad-step s3" aria-label="reacted laughing">😂</span>
      </div>
      <Bubble who="them" step={2} small>bro 💀</Bubble>
    </div>
  ),
  activity: () => (
    <div className="ad-chat">
      <p className="ad-dm-head">Messages · lucky</p>
      <Bubble who="them" step={1}>meet at 5?<span className="ad-edited ad-step s3"> → 6 (edited)</span></Bubble>
      <div className="ad-mine ad-step s2">
        <Bubble who="me" step={2}>sure, see u there</Bubble>
        <span className="ad-react small ad-step s3" aria-label="they reacted with a heart">❤️</span>
      </div>
      <p className="ad-seen ad-step s3">Seen</p>
    </div>
  ),
};

export default function AutomationDemo({ kind, label }) {
  const Demo = DEMOS[kind];
  if (!Demo) return null;
  return (
    <div className="ad-phone" role="img" aria-label={label}>
      <div className="ad-notch" aria-hidden="true" />
      <div className="ad-screen" aria-hidden="true"><Demo /></div>
    </div>
  );
}
