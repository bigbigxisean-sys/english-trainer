/* ============================================================
   内容库：材料 / 语块 / 语音规则 / 校准测试
   ============================================================ */

const MATERIALS = [
  /* ---------- A2 基础 ---------- */
  { id: 'a2-1', level: 'A2', title: 'Morning Routine', focus: '弱读 of / to / for', text:
    "I get up at six thirty every morning. First I make a cup of coffee, and then I check my phone for a few minutes. I leave home at seven fifteen. The bus is usually full, so I stand near the door. I start work at eight, and I always have lunch with my team." },
  { id: 'a2-2', level: 'A2', title: 'At the Supermarket', focus: '词尾 -s / 数字', text:
    "I need some milk, two kilos of rice, and a bag of apples. The shop near my home is small, but the prices are good. Yesterday I bought three boxes of eggs and a bottle of oil. The cashier asked me if I wanted a bag, and I said no, because I brought my own." },
  { id: 'a2-3', level: 'A2', title: 'A Rainy Day', focus: '连读 it was / 弱读 and', text:
    "It was raining hard when I left the office. I did not have an umbrella, so I waited under a tree. A woman next to me said the rain would stop soon. She was right. Ten minutes later the sky opened up, and I walked home in the cool air." },
  { id: 'a2-4', level: 'A2', title: 'My New Phone', focus: '缩略 I\'d / 词尾 -ed', text:
    "I bought a new phone last week. It is smaller than my old one, and the camera is much better. I took about fifty pictures on the first day. My daughter laughed at me because I could not find the power button. I still think it was a good buy." },
  { id: 'a2-5', level: 'A2', title: 'The School Run', focus: '弱读 the / 连读 pick_up', text:
    "Every morning I drive my daughter to school. The trip takes about twenty minutes if the traffic is light. We listen to music in the car, and she tells me about her friends. On the way back, I stop at a small shop and buy breakfast. It is my favorite part of the day." },
  { id: 'a2-6', level: 'A2', title: 'Weekend Plans', focus: 'going to / 弱读 to', text:
    "This weekend we are going to visit my parents. My mother is going to cook fish, and my father is going to show us his garden. The children are going to play outside all afternoon. I am going to take a long walk and maybe read a book." },

  /* ---------- B1 中级 ---------- */
  { id: 'b1-1', level: 'B1', title: 'A Delayed Flight', focus: '连读 check_in / 弱读 have been', text:
    "Our flight was supposed to leave at nine, but the crew found a problem with one of the engines. We waited in the departure lounge for almost three hours. The airline gave us a meal voucher and told us to check the board for updates. In the end we took off at noon and landed just after two." },
  { id: 'b1-2', level: 'B1', title: 'Learning to Cook', focus: '弱读 a / of，词尾 -ed', text:
    "I started cooking seriously about two years ago. At first I followed recipes very carefully, and everything took twice as long as it should. Now I can make a few dishes without looking at the book. My best friend says my noodles are better than the ones in the restaurant, but I think she is just being kind." },
  { id: 'b1-3', level: 'B1', title: 'Moving to a New City', focus: '连读 moved_to / 缩略 I\'ve', text:
    "When I moved to this city, I did not know anyone. The first month was hard. I ate alone, and I spent most evenings walking around the streets, trying to learn the map. Then a colleague invited me to join a weekend football group. I have been playing with them ever since, and most of my friends now come from that group." },
  { id: 'b1-4', level: 'B1', title: 'A Job Interview', focus: '弱读 for / to，句子重音', text:
    "The interview lasted about forty minutes. They asked me why I wanted to leave my current job, and I told them the truth: I wanted more responsibility. Then they asked me to describe a problem I had solved. I talked about a project that had gone badly at first, and how we fixed it in the end." },
  { id: 'b1-5', level: 'B1', title: 'The Coffee Shop Habit', focus: '连读 cup_of / 弱读 and', text:
    "There is a small coffee shop near my office, and I go there almost every morning. The owner knows my order before I speak. I used to think it was a waste of money, but now I see it as a small break before the day begins. Ten minutes with a cup of coffee can change the mood of the whole morning." },
  { id: 'b1-6', level: 'B1', title: 'A Small Misunderstanding', focus: '弱读 can / can\'t，缩略 don\'t', text:
    "I once told a colleague that the report was fine, and he thought I meant it was excellent. He sent it to the director without changing anything. The next day we had a long conversation about the difference between fine and good. Now I try to be more specific when I give feedback, even if it takes longer." },

  /* ---------- B2 中高级 ---------- */
  { id: 'b2-1', level: 'B2', title: 'The Cost of Convenience', focus: '连读 a_lot_of，弱读 than', text:
    "We have traded a great deal of time for a little convenience. Food arrives in twenty minutes, and we no longer need to plan a meal. But something is lost in the exchange: the small decisions that used to fill an evening. Convenience is not free. It is paid for in attention, and attention is the one resource we cannot get back." },
  { id: 'b2-2', level: 'B2', title: 'Presenting Numbers', focus: '数字连读，弱读 of / per', text:
    "When you present numbers, the figure matters less than the story around it. A rise of twelve percent means nothing until you explain what caused it. Start with the conclusion, then show the evidence. If the audience remembers only one number, make sure it is the one that changes a decision." },
  { id: 'b2-3', level: 'B2', title: 'Why Meetings Fail', focus: '弱读 that / to，连读 ended_up', text:
    "Most meetings fail before they begin, because nobody agrees on what the meeting is for. People arrive with different questions and leave with different answers. The fix is unglamorous: write down the decision you need, send it out in advance, and end the meeting when the decision is made. Everything else is conversation." },
  { id: 'b2-4', level: 'B2', title: 'A Difficult Client', focus: '弱读 would / have，连读 push_back', text:
    "The client wanted the project finished in half the time, at the same price. I did not say yes, and I did not say no. I asked what would happen if we delivered a smaller version first. That question changed the conversation. He had not considered a phased approach, and once he did, the deadline stopped being the problem." },
  { id: 'b2-5', level: 'B2', title: 'Remote Work Trade-offs', focus: '连读 work_from，弱读 as', text:
    "Remote work removes the commute and returns the hours. It also removes the accidental conversations that used to solve problems before they became meetings. Teams that do it well are deliberate about both: they protect the hours, and they schedule the accidents. The rest discover, slowly, that they have saved time and lost context." },
  { id: 'b2-6', level: 'B2', title: 'Reading the Room', focus: '弱读 of / and，语调', text:
    "In a meeting, the most important information is rarely in the words. It is in who speaks first, who interrupts, and who checks their phone when a certain name comes up. Learning to read a room is not about being clever. It is about paying attention to the signals that people send without meaning to." },

  /* ---------- C1 高级 ---------- */
  { id: 'c1-1', level: 'C1', title: 'The Illusion of Multitasking', focus: '长句切分，弱读 that', text:
    "What we call multitasking is, for the most part, a rapid sequence of switches, each one carrying a cost that we rarely count. The mind does not run two trains of thought in parallel; it abandons one, picks up another, and pays a small tax on the way back. Over a day, the taxes compound into something that looks a great deal like lost time." },
  { id: 'c1-2', level: 'C1', title: 'Negotiating Under Uncertainty', focus: '弱读 would / of，连读 in_advance', text:
    "The hardest negotiations are not the ones where the other side is hostile, but the ones where neither side knows what the future holds. In that fog, certainty is a currency. Whoever can describe the risk most clearly, without pretending to eliminate it, tends to earn the room's trust. Precision, not confidence, is what moves the deal." },
  { id: 'c1-3', level: 'C1', title: "What Data Can't Tell You", focus: '缩略 can\'t / it\'s，连读 figure_out', text:
    "Data will tell you what happened, and with enough care, roughly why. It will not tell you what matters. That judgment comes from somewhere else: from having sat with the people the numbers describe, and from knowing which of your questions was worth asking in the first place. The dashboard is a map, not a destination." },
  { id: 'c1-4', level: 'C1', title: 'The Architecture of Trust', focus: '弱读 as / to，长句停顿', text:
    "Trust is built in small, unremarkable moments: the promise kept when it was inconvenient, the error admitted before it was discovered, the credit given away. None of these gestures is dramatic, and none of them can be manufactured at scale. Which is precisely why they remain, in most organizations, the scarcest form of capital." },
  { id: 'c1-5', level: 'C1', title: 'Language and Thought', focus: '弱读 of / that，连读 depends_on', text:
    "The language you think in shapes what you notice, though not as much as we once believed. Speakers of languages that divide the world into different categories learn to attend to different details. The effect is subtle and cumulative, more like a habit of attention than a prison of thought, and it disappears the moment you have a reason to look elsewhere." },
  { id: 'c1-6', level: 'C1', title: 'The Long Game', focus: '弱读 and / of，节奏', text:
    "Almost everything worth doing takes longer than the people doing it expect. The ones who finish are rarely the most talented; they are the ones who arranged their lives so that quitting would have been more trouble than continuing. That is not discipline. It is design, and it can be borrowed." }
];

/* ---------- 语块库（复习卡）---------- */
const CHUNKS = [
  { tag: '会议', front: "Let me walk you through the numbers.", back: "我来带你过一遍这些数字。", ex: "Let me walk you through the numbers first, then we can discuss the risks." },
  { tag: '会议', front: "Can I just push back on that?", back: "我能对这个提点不同意见吗？", ex: "Can I just push back on that? I think the timeline is too tight." },
  { tag: '会议', front: "Where are we on this?", back: "这件事现在到哪一步了？", ex: "Quick check — where are we on the vendor contract?" },
  { tag: '会议', front: "Let's park that for now.", back: "这个先放一放。", ex: "Good point, but let's park that for now and come back to it." },
  { tag: '会议', front: "To make sure I've got this right…", back: "我确认一下我理解得对不对……", ex: "To make sure I've got this right, you want the report by Friday, not Monday." },
  { tag: '会议', front: "That's a fair point.", back: "这话有道理。", ex: "That's a fair point, though I'd still like to see the data." },
  { tag: '会议', front: "Can we take that offline?", back: "这个我们私下再聊？", ex: "Can we take that offline? It's a bigger topic than we have time for." },
  { tag: '汇报', front: "The short version is…", back: "简单说就是……", ex: "The short version is we're behind on two of the five milestones." },
  { tag: '汇报', front: "What this tells us is…", back: "这说明的是……", ex: "What this tells us is that the drop is seasonal, not structural." },
  { tag: '汇报', front: "Compared with last quarter…", back: "和上季度相比……", ex: "Compared with last quarter, margin is up about two points." },
  { tag: '汇报', front: "I'd flag one risk here.", back: "这里我要提示一个风险。", ex: "I'd flag one risk here: the savings depend on volume holding." },
  { tag: '汇报', front: "That's roughly in line with what we expected.", back: "这大致符合我们的预期。", ex: "That's roughly in line with what we expected, maybe slightly better." },
  { tag: '汇报', front: "Let me put that in context.", back: "我来说说这个背景。", ex: "Let me put that in context — this is the third year of the program." },
  { tag: '协商', front: "What would it take to make this work?", back: "要做到这件事需要什么条件？", ex: "What would it take to make this work within the current budget?" },
  { tag: '协商', front: "I can live with that if…", back: "如果……的话我可以接受。", ex: "I can live with that if we revisit the price in six months." },
  { tag: '协商', front: "That's outside what I can agree to today.", back: "这超出了我今天能答应的范围。", ex: "That's outside what I can agree to today, but I'll take it back to the team." },
  { tag: '协商', front: "Let's split the difference.", back: "我们各让一步吧。", ex: "You want ninety days, we want sixty — let's split the difference." },
  { tag: '协商', front: "Can we put a number on that?", back: "能给个具体数字吗？", ex: "Can we put a number on that? Rough order of magnitude is fine." },
  { tag: '协商', front: "I'd rather not commit to that yet.", back: "这个我还不想先承诺。", ex: "I'd rather not commit to that yet until we've seen the pilot results." },
  { tag: '日常', front: "I'm swamped this week.", back: "我这周忙得不可开交。", ex: "I'm swamped this week — can we push it to Monday?" },
  { tag: '日常', front: "That works for me.", back: "我这边可以。", ex: "Tuesday at three? That works for me." },
  { tag: '日常', front: "I'll get back to you on that.", back: "这个我回头答复你。", ex: "I'll get back to you on that once I've checked with finance." },
  { tag: '日常', front: "Sorry, I missed that.", back: "不好意思，刚才没听清。", ex: "Sorry, I missed that — could you say the date again?" },
  { tag: '日常', front: "Just to be clear…", back: "我说清楚一点……", ex: "Just to be clear, the deadline is Friday, not the delivery date." },
  { tag: '日常', front: "It slipped my mind.", back: "我给忘了。", ex: "It slipped my mind — I'll send it this afternoon." },
  { tag: '日常', front: "I'm not following.", back: "我没跟上你的意思。", ex: "Sorry, I'm not following — which project are you referring to?" },
  { tag: '闲聊', front: "How's your week going?", back: "这周怎么样？", ex: "How's your week going? Busy as usual?" },
  { tag: '闲聊', front: "Long time no see.", back: "好久不见。", ex: "Long time no see — how was the trip?" },
  { tag: '闲聊', front: "I've been meaning to ask…", back: "我一直想问你……", ex: "I've been meaning to ask — how did the certification go?" },
  { tag: '闲聊', front: "That sounds rough.", back: "听起来挺难的。", ex: "Three flights in one week? That sounds rough." },
  { tag: '闲聊', front: "Anyway, I should let you go.", back: "那先不打扰你了。", ex: "Anyway, I should let you go — talk soon." },
  { tag: '闲聊', front: "Let's grab a coffee sometime.", back: "找时间喝杯咖啡吧。", ex: "Let's grab a coffee sometime next week." },

  /* 语音高频组合 */
  { tag: '连读', front: "want to → wanna", back: "口语中 want to 常读成 wanna", ex: "I wanna check the numbers first." },
  { tag: '连读', front: "going to → gonna", back: "口语中 going to 常读成 gonna", ex: "We're gonna need another week." },
  { tag: '连读', front: "kind of → kinda", back: "口语中 kind of 弱化为 kinda", ex: "It's kinda urgent." },
  { tag: '连读', front: "a lot of → a lotta", back: "a lot of 连读", ex: "That's a lotta work for one person." },
  { tag: '连读', front: "did you → didja", back: "did you 连读成 didja", ex: "Didja see the email?" },
  { tag: '连读', front: "what are you → whatcha", back: "what are you 连读", ex: "Whatcha working on?" },
  { tag: '弱读', front: "for → /fə/", back: "介词 for 弱读成轻短的 fə", ex: "This is for the team." },
  { tag: '弱读', front: "of → /əv/ 或 /ə/", back: "of 常弱化成 əv，甚至只剩 ə", ex: "a cup of tea → a cuppa tea" },
  { tag: '弱读', front: "to → /tə/", back: "to 弱读成 tə", ex: "I need to go." },
  { tag: '弱读', front: "can → /kən/ vs can't → /kænt/", back: "肯定 can 弱读很短，否定 can't 重读且清晰", ex: "I can do it / I can't do it" },
  { tag: '弱读', front: "and → /ən/", back: "and 在句中常弱读成 ən", ex: "bread and butter" },
  { tag: '弱读', front: "them → /əm/", back: "them 常弱读丢掉 th", ex: "Tell 'em I called." }
];

/* ---------- 语音规则速查 ---------- */
const PHON_RULES = [
  { t: '1. 句子重音 > 单音准确', d: '可懂度主要由重音和节奏决定。先找准每句的 2–3 个实词重音，再修单个音。' },
  { t: '2. 功能词一律弱读', d: 'a / an / the / of / to / for / and / can / have / was 在句中都要弱化。听不懂多半是没预期到它们会变短。' },
  { t: '3. 词尾必须出声', d: '中文没有 -s / -ed / -ts 的尾音习惯。复数、过去式、第三人称单数丢了，语法信息就全丢了。' },
  { t: '4. 连读三规则', d: '辅音+元音连（an apple → a-napple）；相同辅音合并（just take）；元音+元音加滑音（go on → go-w-on）。' },
  { t: '5. 失去爆破', d: 'p/b/t/d/k/g 后接辅音时只做口型不出声：next day / hot tea / big problem。' },
  { t: '6. 缩略先于连读', d: "I'd / I've / we'll / they're 先练熟，再练连读。缩略听不出来，整句就断了。" },
  { t: '7. 数字与专名单独练', d: '十五 / 五十、十三 / 三十、年份、金额——这些是听写错误的高发区，单独做最小对立训练。' },
  { t: '8. 影子跟读要落后半句', d: '不是同时说，是落后 0.5–1 秒跟着说。同时说等于朗读，练不到耳朵。' }
];

/* ---------- 校准测试（分级听写）---------- */
const PLACEMENT = [
  { tier: 1, level: 'A2', text: "I usually walk to work in the morning." },
  { tier: 1, level: 'A2', text: "She bought two kilos of rice yesterday." },
  { tier: 1, level: 'A2', text: "We are going to visit my parents this weekend." },
  { tier: 2, level: 'B1', text: "The meeting was moved to Thursday afternoon because of the storm." },
  { tier: 2, level: 'B1', text: "I have been working on this report for almost three weeks." },
  { tier: 2, level: 'B1', text: "He said he would call me back before the end of the day." },
  { tier: 3, level: 'B2', text: "What we found was that most of the delay came from a single approval step." },
  { tier: 3, level: 'B2', text: "If the numbers hold, we should be able to bring the cost down by a third." },
  { tier: 3, level: 'B2', text: "The client wanted the project finished in half the time, at the same price." },
  { tier: 4, level: 'C1', text: "The argument is not that the data is wrong, but that it answers a narrower question than we assumed." },
  { tier: 4, level: 'C1', text: "Whoever can describe the risk most clearly, without pretending to eliminate it, tends to earn the room's trust." },
  { tier: 4, level: 'C1', text: "None of these gestures is dramatic, and none of them can be manufactured at scale." }
];

/* ---------- 级别配置 ---------- */
/* ---------- 月度基准：固定音频，用来做同格式重测 ---------- */
const BENCH = {
  audio: 'assets/audio/bench-a.mp3',
  voice: 'en-GB-RyanNeural',
  words: 106,
  text: `Last spring a small logistics company in Leeds decided to test a four-day week. Everyone expected the pilot to fail, because the team was already handling about two hundred and forty deliveries a day. Instead, the number of late shipments dropped by nearly a third, and staff reported sleeping almost an hour longer each night. The director, a former accountant, was careful about one thing: she refused to call it a permanent change. Three months later the company kept the new schedule, but only after cutting two weekly meetings and moving the morning briefing to eight fifteen. The lesson, she says, was not about working less.`
};

/* ---------- 内置材料的音频（edge-tts 预生成，assets/audio/）---------- */
const MATERIAL_AUDIO = {
 "a2-1": {
  "a": "assets/audio/a2-1.mp3?v=11",
  "n": "en-US-AriaNeural",
  "s": [
   "assets/audio/a2-1-s1.mp3?v=11",
   "assets/audio/a2-1-s2.mp3?v=11",
   "assets/audio/a2-1-s3.mp3?v=11",
   "assets/audio/a2-1-s4.mp3?v=11",
   "assets/audio/a2-1-s5.mp3?v=11"
  ]
 },
 "a2-2": {
  "a": "assets/audio/a2-2.mp3?v=11",
  "n": "en-US-GuyNeural",
  "s": [
   "assets/audio/a2-2-s1.mp3?v=11",
   "assets/audio/a2-2-s2.mp3?v=11",
   "assets/audio/a2-2-s3.mp3?v=11",
   "assets/audio/a2-2-s4.mp3?v=11"
  ]
 },
 "a2-3": {
  "a": "assets/audio/a2-3.mp3?v=11",
  "n": "en-GB-SoniaNeural",
  "s": [
   "assets/audio/a2-3-s1.mp3?v=11",
   "assets/audio/a2-3-s2.mp3?v=11",
   "assets/audio/a2-3-s3.mp3?v=11",
   "assets/audio/a2-3-s4.mp3?v=11",
   "assets/audio/a2-3-s5.mp3?v=11"
  ]
 },
 "a2-4": {
  "a": "assets/audio/a2-4.mp3?v=11",
  "n": "en-US-JennyNeural",
  "s": [
   "assets/audio/a2-4-s1.mp3?v=11",
   "assets/audio/a2-4-s2.mp3?v=11",
   "assets/audio/a2-4-s3.mp3?v=11",
   "assets/audio/a2-4-s4.mp3?v=11",
   "assets/audio/a2-4-s5.mp3?v=11"
  ]
 },
 "a2-5": {
  "a": "assets/audio/a2-5.mp3?v=11",
  "n": "en-US-AriaNeural",
  "s": [
   "assets/audio/a2-5-s1.mp3?v=11",
   "assets/audio/a2-5-s2.mp3?v=11",
   "assets/audio/a2-5-s3.mp3?v=11",
   "assets/audio/a2-5-s4.mp3?v=11",
   "assets/audio/a2-5-s5.mp3?v=11"
  ]
 },
 "a2-6": {
  "a": "assets/audio/a2-6.mp3?v=11",
  "n": "en-US-GuyNeural",
  "s": [
   "assets/audio/a2-6-s1.mp3?v=11",
   "assets/audio/a2-6-s2.mp3?v=11",
   "assets/audio/a2-6-s3.mp3?v=11",
   "assets/audio/a2-6-s4.mp3?v=11"
  ]
 },
 "b1-1": {
  "a": "assets/audio/b1-1.mp3?v=11",
  "n": "en-GB-SoniaNeural",
  "s": [
   "assets/audio/b1-1-s1.mp3?v=11",
   "assets/audio/b1-1-s2.mp3?v=11",
   "assets/audio/b1-1-s3.mp3?v=11",
   "assets/audio/b1-1-s4.mp3?v=11"
  ]
 },
 "b1-2": {
  "a": "assets/audio/b1-2.mp3?v=11",
  "n": "en-US-JennyNeural",
  "s": [
   "assets/audio/b1-2-s1.mp3?v=11",
   "assets/audio/b1-2-s2.mp3?v=11",
   "assets/audio/b1-2-s3.mp3?v=11",
   "assets/audio/b1-2-s4.mp3?v=11"
  ]
 },
 "b1-3": {
  "a": "assets/audio/b1-3.mp3?v=11",
  "n": "en-US-AriaNeural",
  "s": [
   "assets/audio/b1-3-s1.mp3?v=11",
   "assets/audio/b1-3-s2.mp3?v=11",
   "assets/audio/b1-3-s3.mp3?v=11",
   "assets/audio/b1-3-s4.mp3?v=11",
   "assets/audio/b1-3-s5.mp3?v=11"
  ]
 },
 "b1-4": {
  "a": "assets/audio/b1-4.mp3?v=11",
  "n": "en-US-GuyNeural",
  "s": [
   "assets/audio/b1-4-s1.mp3?v=11",
   "assets/audio/b1-4-s2.mp3?v=11",
   "assets/audio/b1-4-s3.mp3?v=11",
   "assets/audio/b1-4-s4.mp3?v=11"
  ]
 },
 "b1-5": {
  "a": "assets/audio/b1-5.mp3?v=11",
  "n": "en-GB-SoniaNeural",
  "s": [
   "assets/audio/b1-5-s1.mp3?v=11",
   "assets/audio/b1-5-s2.mp3?v=11",
   "assets/audio/b1-5-s3.mp3?v=11",
   "assets/audio/b1-5-s4.mp3?v=11"
  ]
 },
 "b1-6": {
  "a": "assets/audio/b1-6.mp3?v=11",
  "n": "en-US-JennyNeural",
  "s": [
   "assets/audio/b1-6-s1.mp3?v=11",
   "assets/audio/b1-6-s2.mp3?v=11",
   "assets/audio/b1-6-s3.mp3?v=11",
   "assets/audio/b1-6-s4.mp3?v=11"
  ]
 },
 "b2-1": {
  "a": "assets/audio/b2-1.mp3?v=11",
  "n": "en-US-AriaNeural",
  "s": [
   "assets/audio/b2-1-s1.mp3?v=11",
   "assets/audio/b2-1-s2.mp3?v=11",
   "assets/audio/b2-1-s3.mp3?v=11",
   "assets/audio/b2-1-s4.mp3?v=11",
   "assets/audio/b2-1-s5.mp3?v=11"
  ]
 },
 "b2-2": {
  "a": "assets/audio/b2-2.mp3?v=11",
  "n": "en-US-GuyNeural",
  "s": [
   "assets/audio/b2-2-s1.mp3?v=11",
   "assets/audio/b2-2-s2.mp3?v=11",
   "assets/audio/b2-2-s3.mp3?v=11",
   "assets/audio/b2-2-s4.mp3?v=11"
  ]
 },
 "b2-3": {
  "a": "assets/audio/b2-3.mp3?v=11",
  "n": "en-GB-SoniaNeural",
  "s": [
   "assets/audio/b2-3-s1.mp3?v=11",
   "assets/audio/b2-3-s2.mp3?v=11",
   "assets/audio/b2-3-s3.mp3?v=11",
   "assets/audio/b2-3-s4.mp3?v=11"
  ]
 },
 "b2-4": {
  "a": "assets/audio/b2-4.mp3?v=11",
  "n": "en-US-JennyNeural",
  "s": [
   "assets/audio/b2-4-s1.mp3?v=11",
   "assets/audio/b2-4-s2.mp3?v=11",
   "assets/audio/b2-4-s3.mp3?v=11",
   "assets/audio/b2-4-s4.mp3?v=11",
   "assets/audio/b2-4-s5.mp3?v=11"
  ]
 },
 "b2-5": {
  "a": "assets/audio/b2-5.mp3?v=11",
  "n": "en-US-AriaNeural",
  "s": [
   "assets/audio/b2-5-s1.mp3?v=11",
   "assets/audio/b2-5-s2.mp3?v=11",
   "assets/audio/b2-5-s3.mp3?v=11",
   "assets/audio/b2-5-s4.mp3?v=11"
  ]
 },
 "b2-6": {
  "a": "assets/audio/b2-6.mp3?v=11",
  "n": "en-US-GuyNeural",
  "s": [
   "assets/audio/b2-6-s1.mp3?v=11",
   "assets/audio/b2-6-s2.mp3?v=11",
   "assets/audio/b2-6-s3.mp3?v=11",
   "assets/audio/b2-6-s4.mp3?v=11"
  ]
 },
 "c1-1": {
  "a": "assets/audio/c1-1.mp3?v=11",
  "n": "en-GB-SoniaNeural",
  "s": [
   "assets/audio/c1-1-s1.mp3?v=11",
   "assets/audio/c1-1-s2.mp3?v=11",
   "assets/audio/c1-1-s3.mp3?v=11"
  ]
 },
 "c1-2": {
  "a": "assets/audio/c1-2.mp3?v=11",
  "n": "en-US-JennyNeural",
  "s": [
   "assets/audio/c1-2-s1.mp3?v=11",
   "assets/audio/c1-2-s2.mp3?v=11",
   "assets/audio/c1-2-s3.mp3?v=11",
   "assets/audio/c1-2-s4.mp3?v=11"
  ]
 },
 "c1-3": {
  "a": "assets/audio/c1-3.mp3?v=11",
  "n": "en-US-AriaNeural",
  "s": [
   "assets/audio/c1-3-s1.mp3?v=11",
   "assets/audio/c1-3-s2.mp3?v=11",
   "assets/audio/c1-3-s3.mp3?v=11",
   "assets/audio/c1-3-s4.mp3?v=11"
  ]
 },
 "c1-4": {
  "a": "assets/audio/c1-4.mp3?v=11",
  "n": "en-US-GuyNeural",
  "s": [
   "assets/audio/c1-4-s1.mp3?v=11",
   "assets/audio/c1-4-s2.mp3?v=11",
   "assets/audio/c1-4-s3.mp3?v=11"
  ]
 },
 "c1-5": {
  "a": "assets/audio/c1-5.mp3?v=11",
  "n": "en-GB-SoniaNeural",
  "s": [
   "assets/audio/c1-5-s1.mp3?v=11",
   "assets/audio/c1-5-s2.mp3?v=11",
   "assets/audio/c1-5-s3.mp3?v=11"
  ]
 },
 "c1-6": {
  "a": "assets/audio/c1-6.mp3?v=11",
  "n": "en-US-JennyNeural",
  "s": [
   "assets/audio/c1-6-s1.mp3?v=11",
   "assets/audio/c1-6-s2.mp3?v=11",
   "assets/audio/c1-6-s3.mp3?v=11",
   "assets/audio/c1-6-s4.mp3?v=11"
  ]
 }
};
MATERIALS.forEach(m => {
  const a = MATERIAL_AUDIO[m.id];
  if (!a) return;
  m.audio = a.a; m.audioName = a.n; m.segs = a.s;
});

const LEVELS = {
  A2: { name: 'A2 基础', wpmMin: 60, wpmMax: 80, pass: 75, minutes: 25, note: '先把弱读和词尾听出来，材料短、语速慢' },
  B1: { name: 'B1 中级', wpmMin: 80, wpmMax: 100, pass: 80, minutes: 35, note: '开始练连读和句子重音，材料进入日常对话' },
  B2: { name: 'B2 中高级', wpmMin: 100, wpmMax: 120, pass: 85, minutes: 45, note: '真实语速，重点在长句切分和语块提取' },
  C1: { name: 'C1 高级', wpmMin: 120, wpmMax: 145, pass: 90, minutes: 45, note: '复杂句、弱读密集，目标是零字幕理解与自然表达' }
};

/* ---------- 月度评估题库 ---------- */
const ASSESS_PROMPTS = [
  "Describe something you did last week that took longer than you expected.",
  "Explain a decision you made recently and why you made it.",
  "Talk about a problem at work and how you handled it.",
  "Describe a place you would like to visit and why.",
  "Explain something you learned this year to someone who knows nothing about it.",
  "Describe a person who has influenced you.",
  "What would you change about your daily routine, and why?",
  "Tell the story of a time you were wrong about something."
];
