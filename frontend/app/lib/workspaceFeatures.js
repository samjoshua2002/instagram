/**
 * Feature Store labels shared by the settings page, the mode switch and the nav
 * (PLAN.md §4). Keys match services/workspaceFeatureService.js FEATURE_KEYS.
 */
export const WORKSPACE_MODES = [
  { key: 'personal', label: 'Personal', hint: 'Your own voice, reel reactions and stickers' },
  { key: 'business', label: 'Business', hint: 'Brand voice, documents, leads and bookings' },
];

export const FEATURE_GROUPS = [
  {
    title: 'Conversation',
    features: [
      { key: 'antiAiHumanMimicry', label: 'Human mimicry & anti-AI cadence', hint: 'Typing delays, short bursts and natural slang so replies feel human.', steps: ["Turn it on.","Replies wait like you do (your real reply speed), then go out as short separate messages.","Voice Check shows how close the AI is to your texting style."], setupHref: '/voice', setupLabel: 'Open Voice Check' },
      { key: 'multiLanguageMirroring', label: 'Multi-language mirroring', hint: 'Reply in the language and script the other person writes in.', steps: ["Turn it on.","Someone writes in Tamil, Tanglish, Hindi, Spanish…: the reply comes back in the same language and script.","Nothing to set up."] },
      { key: 'reelEmojiReactions', label: 'Reel reactions', hint: 'React to shared reels and posts with a tone-matched emoji or line.', steps: ["Turn it on.","When someone sends you a reel, the bot reacts to some of them with an emoji that fits (😂 😢 😮 👍 ❤️).","It leaves most reels alone, like a person would."] },
      { key: 'mediaStickerVault', label: 'Meme & sticker vault', hint: 'Send stickers and GIFs from your Media Vault when they fit.', steps: ["Save stickers and GIFs in Media Vault (or keep ones friends send you).","Turn it on.","The bot sends one when it fits the moment, not every time."], setupHref: '/vault', setupLabel: 'Open Media Vault' },
    ],
  },
  {
    title: 'Business tools',
    features: [
      { key: 'ragKnowledgeBase', label: 'Document knowledge vault (RAG)', hint: 'Answer from your uploaded menus, price lists and policies.', steps: ["Upload your menu, price list, FAQ or policies in Document Vault.","Turn it on.","When someone asks, the bot answers from your documents, and never makes up prices."], setupHref: '/documents', setupLabel: 'Open Document Vault' },
      { key: 'commentReplies', label: 'Comment replies', hint: 'Main switch for all posts. On: every post and reel gets comment replies automatically (turn single posts off in Automations). Off: no comments are answered.', steps: ["Turn it on (needs Instagram reconnected once for comments access).","The bot answers comments on your posts, reels and Lives. Questions it knows get answered right there; prices, links and private stuff go by DM.","Describe a post in Automations so the bot can explain and guide people on it."], setupHref: '/automations', setupLabel: 'Open Automations' },
      { key: 'commentCodeWords', label: 'Comment code words', hint: 'Main switch for code words. On: anyone who comments your word (e.g. GUIDE) gets your link or file by DM. Off: no code words work.', steps: ["In Automations, add a code word like GUIDE with a link or a file (PDF, image, video).","Mention it in your caption: “comment GUIDE and I’ll DM it”.","Everyone who comments it gets it in their DMs, plus a reply under their comment."], setupHref: '/automations', setupLabel: 'Add code words' },
      { key: 'leadExtraction', label: 'Lead extraction', hint: 'Pick out names, phone numbers and buying intent from chats.', steps: ["Turn it on.","When someone shares their name, number or what they want to buy, it is saved as a lead.","See leads in Analytics."], setupHref: '/analytics', setupLabel: 'Open Analytics' },
      { key: 'bookingScheduler', label: 'Booking scheduler', hint: 'Offer open slots and take appointments inside the DM.', steps: ["Turn it on.","When someone wants to book, the bot offers your open slots right in the chat.","The booking is saved and shows on Home."] },
      { key: 'humanHandoffInbox', label: 'Human handoff inbox', hint: 'Pause the bot and flag the chat when a person needs you.', steps: ["Turn it on.","If someone asks for a real person or something needs you, the bot pauses that chat.","You get notified and reply yourself."] },
    ],
  },
  {
    title: 'Platform',
    features: [
      { key: 'byoLlmCustomEndpoint', label: 'Bring your own AI model', hint: 'Use your own OpenAI-compatible endpoint or a local Ollama model.', steps: ["Set your own OpenAI-compatible endpoint or a local Ollama model.","Turn it on.","Replies are written by your model instead of the built-in one."], setupHref: '/settings/model', setupLabel: 'Set up your model' },
      { key: 'desktopPushAlerts', label: 'Browser push alerts', hint: 'Browser notifications for new messages, new people, leads and handoffs.', steps: ["Turn it on and allow notifications when the browser asks.","You get alerts for new messages, new people, leads and chats that need you.","Works while the app is open in a tab."] },
    ],
  },
];

/** Mode for the UI before the store has loaded: falls back to the reply voice. */
export function currentMode(workspaceFeatures, user) {
  // Hybrid was removed: old Hybrid workspaces show as Personal (same voice)
  if (workspaceFeatures?.activeMode === 'hybrid') return 'personal';
  if (workspaceFeatures?.activeMode) return workspaceFeatures.activeMode;
  return ['business', 'agency'].includes(user?.accountType) ? 'business' : 'personal';
}

/** True unless the store has loaded and the flag is off (keeps nav stable while loading). */
export function isFeatureOn(workspaceFeatures, key) {
  return workspaceFeatures?.enabledFeatures?.[key] !== false;
}
