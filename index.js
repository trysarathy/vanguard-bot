require('dotenv').config();
const http = require('http');
http.createServer((req, res) => res.end('Vanguard is running!')).listen(process.env.PORT || 3000);
const TelegramBot = require('node-telegram-bot-api').default || require('node-telegram-bot-api');
const { createClient } = require('@supabase/supabase-js');

const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true });
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

async function getUser(telegramId) {
  const { data } = await supabase
    .from('vanguard_users')
    .select('*')
    .eq('telegram_id', telegramId)
    .single();
  return data;
}

async function upsertUser(telegramId, username, updates) {
  await supabase.from('vanguard_users').upsert({
    telegram_id: telegramId,
    telegram_username: username,
    ...updates,
  }, { onConflict: 'telegram_id' });
}

function getAvatar(userType, pain) {
  if (userType === 'international' || (pain && (pain.includes('remittance') || pain.includes('fx') || pain.includes('parents')))) {
    return { emoji: '🐘', name: 'THE ELEPHANT', desc: 'Two currencies. One income. You carry more than just yourself.' };
  }
  if (userType === 'new_arrival') {
    return { emoji: '🦋', name: 'THE BUTTERFLY', desc: 'New city. New money system. Everything feels unfamiliar.' };
  }
  if (userType === 'professional') {
    return { emoji: '🦁', name: 'THE LION', desc: 'Earning well. Still anxious at month-end. You need clarity, not lectures.' };
  }
  if (userType === 'entrepreneur') {
    return { emoji: '🐉', name: 'THE DRAGON', desc: 'Building something. Irregular income. High stakes.' };
  }
  return { emoji: '🦊', name: 'THE FOX', desc: 'Smart about money in theory. Reality keeps disagreeing.' };
}

function kb(buttons) {
  return { reply_markup: { inline_keyboard: buttons } };
}

async function step1(chatId, telegramId, username) {
  await upsertUser(telegramId, username, { current_step: 2 });
  bot.sendMessage(chatId,
    `👋 Quick question — be honest:\n\n*Do you know how much you can spend today?*`,
    {
      parse_mode: 'Markdown',
      ...kb([
        [{ text: '✅ Yes I track everything', callback_data: 'q1_yes' }],
        [{ text: '🤷 Rough idea', callback_data: 'q1_rough' }],
        [{ text: '😬 No clue', callback_data: 'q1_no' }],
        [{ text: '💀 Don\'t ask me this', callback_data: 'q1_scared' }],
      ])
    }
  );
}

async function step2(chatId, telegramId, username, data) {
  await upsertUser(telegramId, username, { current_step: 3, answers: { q1: data } });
  bot.sendMessage(chatId,
    `*Who are you?*`,
    {
      parse_mode: 'Markdown',
      ...kb([
        [{ text: '🎓 Student in Singapore', callback_data: 'type_local' }],
        [{ text: '✈️ International student', callback_data: 'type_international' }],
        [{ text: '💼 Young professional', callback_data: 'type_professional' }],
        [{ text: '🌏 Just moved to Singapore', callback_data: 'type_new_arrival' }],
        [{ text: '🏠 Homemaker', callback_data: 'type_homemaker' }],
        [{ text: '🔥 Entrepreneur', callback_data: 'type_entrepreneur' }],
      ])
    }
  );
}

async function step3(chatId, telegramId, username, data) {
  const userType = data.replace('type_', '');
  await upsertUser(telegramId, username, { current_step: 4, user_type: userType });

  const questions = {
    local: {
      text: '*Biggest money pain right now?*',
      options: [
        [{ text: '😰 Never know if I have enough', callback_data: 'pain_enough' }],
        [{ text: '🍕 Small spends add up and I\'m broke', callback_data: 'pain_small' }],
        [{ text: '💳 Bills sneak up on me', callback_data: 'pain_bills' }],
        [{ text: '🤷 I avoid checking altogether', callback_data: 'pain_avoid' }],
        [{ text: '😤 Habits are the problem not income', callback_data: 'pain_habits' }],
      ]
    },
    international: {
      text: '*What hits hardest?*',
      options: [
        [{ text: '💸 Sending home AND surviving here', callback_data: 'pain_remittance' }],
        [{ text: '😬 Can\'t tell parents if I run out', callback_data: 'pain_parents' }],
        [{ text: '🌏 Currency math never feels right', callback_data: 'pain_fx' }],
        [{ text: '🏠 Rent takes everything', callback_data: 'pain_rent' }],
        [{ text: '📱 No app fits my actual life', callback_data: 'pain_noapp' }],
      ]
    },
    professional: {
      text: '*Real talk — what\'s your money situation?*',
      options: [
        [{ text: '💰 Earning but no idea where it goes', callback_data: 'pain_tracking' }],
        [{ text: '🎯 Good income, terrible savings', callback_data: 'pain_savings' }],
        [{ text: '💔 Supporting family while building my life', callback_data: 'pain_family' }],
        [{ text: '📈 Want to invest but lost on where', callback_data: 'pain_invest' }],
        [{ text: '🔄 Fine until it suddenly isn\'t', callback_data: 'pain_cycle' }],
      ]
    },
    new_arrival: {
      text: '*Biggest Singapore money shock?*',
      options: [
        [{ text: '🏠 Rent is HOW MUCH', callback_data: 'pain_rent' }],
        [{ text: '💸 Still converting in my head', callback_data: 'pain_fx' }],
        [{ text: '📱 Don\'t know which apps to trust', callback_data: 'pain_trust' }],
        [{ text: '😵 Everything at once', callback_data: 'pain_overwhelm' }],
        [{ text: '🍜 Even hawker food adds up', callback_data: 'pain_hawker' }],
      ]
    },
    homemaker: {
      text: '*Biggest challenge managing money?*',
      options: [
        [{ text: '📊 No clear picture of where it goes', callback_data: 'pain_tracking' }],
        [{ text: '😤 Budget never sticks', callback_data: 'pain_budget' }],
        [{ text: '🏦 Depend on others for money info', callback_data: 'pain_depend' }],
        [{ text: '💸 Family expenses across countries', callback_data: 'pain_remittance' }],
        [{ text: '🎯 Survive present vs plan future', callback_data: 'pain_future' }],
      ]
    },
    entrepreneur: {
      text: '*What keeps you up at night?*',
      options: [
        [{ text: '📊 Never know my real monthly income', callback_data: 'pain_salary' }],
        [{ text: '💸 Revenue in, mysteriously gone', callback_data: 'pain_tracking' }],
        [{ text: '😰 One bad month from stress', callback_data: 'pain_stress' }],
        [{ text: '🔄 Fine until suddenly not', callback_data: 'pain_cycle' }],
        [{ text: '🎯 Scared to invest in myself', callback_data: 'pain_invest' }],
      ]
    },
  };

  const q = questions[userType] || questions.local;
  bot.sendMessage(chatId, q.text, { parse_mode: 'Markdown', ...kb(q.options) });
}

async function step4(chatId, telegramId, username, data) {
  await upsertUser(telegramId, username, { current_step: 5, biggest_pain: data });
  bot.sendMessage(chatId,
    `Real talk:\n\n*Your money stress isn't a math problem.*\n\nYNAB 🇺🇸 Dead. Mint 🇺🇸 Dead. Seedly SG — also dead. Dec 2024. 🪦\n\nNobody built something for *your* life.\n\nUntil now.\n\n*What's your honest take on money apps?*`,
    {
      parse_mode: 'Markdown',
      ...kb([
        [{ text: '😤 All boring dashboards', callback_data: 'feeling_boring' }],
        [{ text: '😴 Tried them all, quit them all', callback_data: 'feeling_stopped' }],
        [{ text: '🤔 None fit my actual life', callback_data: 'feeling_nofit' }],
        [{ text: '🙏 I genuinely want something that works', callback_data: 'feeling_want' }],
        [{ text: '🧪 Sceptical but open', callback_data: 'feeling_sceptical' }],
      ])
    }
  );
}

async function step5(chatId, telegramId, username) {
  const user = await getUser(telegramId);
  const avatar = getAvatar(user?.user_type, user?.biggest_pain);
  await upsertUser(telegramId, username, { current_step: 6, avatar: avatar.name });

  bot.sendMessage(chatId, `Calculating your Money Avatar...`, { parse_mode: 'Markdown' });

  setTimeout(() => {
    bot.sendMessage(chatId,
      `${avatar.emoji} *${avatar.name}*\n\n_${avatar.desc}_\n\n*Accurate?*`,
      {
        parse_mode: 'Markdown',
        ...kb([
          [{ text: '🎯 Painfully accurate', callback_data: 'avatar_yes' }],
          [{ text: '👀 How did you know', callback_data: 'avatar_wow' }],
          [{ text: '😅 Mostly yes', callback_data: 'avatar_mostly' }],
          [{ text: '🤷 Not quite', callback_data: 'avatar_no' }],
        ])
      }
    );
  }, 1500);
}

async function step6(chatId, telegramId, username) {
  const user = await getUser(telegramId);
  const avatar = getAvatar(user?.user_type, user?.biggest_pain);
  await upsertUser(telegramId, username, { current_step: 7 });

  bot.sendMessage(chatId,
    `${avatar.emoji} Here's what this actually looks like:\n\n══════════════════\n☀️ *GOOD MORNING*\n\n*SAFE TO SPEND TODAY*\n*S$47* 🟢 _You're safe till the 30th_\n\n💳 Rent: covered ✓\n🍔 Food: on track ✓\n🚇 Transport: fine ✓\n💸 Remittance: accounted ✓\n\n📊 _This month: S$890 spent of S$2,000_\n🧠 _No emotional spending detected this week_\n🔥 _Streak: 7 days — keep going_\n══════════════════\n\nOne number. Every morning. No spreadsheet.\n\n*Reaction?*`,
    {
      parse_mode: 'Markdown',
      ...kb([
        [{ text: '🤯 I need this', callback_data: 'react_need' }],
        [{ text: '😮 Actually useful', callback_data: 'react_useful' }],
        [{ text: '🤔 How does it know all that?', callback_data: 'react_how' }],
        [{ text: '👀 Trying not to be impressed', callback_data: 'react_impressed' }],
        [{ text: '🧐 What\'s the catch', callback_data: 'react_catch' }],
      ])
    }
  );
}

async function step7(chatId, telegramId, username, data) {
  await upsertUser(telegramId, username, { current_step: 8 });

  const extras = {
    react_how: 'You set it up once — budget, fixed costs, currency. It learns the rest. It even spots if you spend more when stressed.\n\n',
    react_catch: 'No catch. Free. No ads. No data selling. Built by a student who lived this problem.\n\n',
    react_impressed: 'Good instinct. Try it and see.\n\n',
  };

  const extra = extras[data] || '';
  bot.sendMessage(chatId,
    `${extra}*Try it — 3 minutes to set up:*\n\n🔗 sarathyv2.vercel.app\n\nFree. No credit card. Works on any phone.\n\n*What would make you use a money app every day?*`,
    {
      parse_mode: 'Markdown',
      ...kb([
        [{ text: '☀️ Daily "you\'re safe" message', callback_data: 'feature_daily' }],
        [{ text: '💰 Actually saves me money', callback_data: 'feature_save' }],
        [{ text: '👥 Friends use it too', callback_data: 'feature_friends' }],
        [{ text: '🌸 Feels like a friend not a bank', callback_data: 'feature_friend' }],
        [{ text: '🎮 Feels like a game', callback_data: 'feature_game' }],
      ])
    }
  );
}

async function step8(chatId, telegramId, username, data) {
  await upsertUser(telegramId, username, { current_step: 9, feature_excited: data });

  bot.sendMessage(chatId,
    `Noted 🌸\n\n*Want early access before full launch?*\n\nYou get features first + your feedback shapes the product.\n\n*In?*`,
    {
      parse_mode: 'Markdown',
      ...kb([
        [{ text: '🙋 Yes — sign me up', callback_data: 'beta_yes' }],
        [{ text: '🔗 Just the app link', callback_data: 'beta_link' }],
        [{ text: '⏳ Maybe later', callback_data: 'beta_later' }],
      ])
    }
  );
}

async function step9(chatId, telegramId, username, data) {
  if (data === 'beta_yes') {
    await upsertUser(telegramId, username, { current_step: 10, wants_beta: true });
    bot.sendMessage(chatId, 'Drop your *name* 👇', { parse_mode: 'Markdown' });
  } else if (data === 'beta_link') {
    await upsertUser(telegramId, username, { current_step: 1 });
    bot.sendMessage(chatId, '🔗 *sarathyv2.vercel.app*\n\n3 minutes to set up. Try it tonight.', { parse_mode: 'Markdown' });
  } else if (data === 'beta_later') {
    await upsertUser(telegramId, username, { current_step: 1 });
    bot.sendMessage(chatId, 'No pressure.\n\n🔗 *sarathyv2.vercel.app*\n\nBookmark it for when the anxiety hits. 🌸', { parse_mode: 'Markdown' });
  }
}

bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  const telegramId = msg.from.id;
  const username = msg.from.username;
  await upsertUser(telegramId, username, { current_step: 1 });
  await step1(chatId, telegramId, username);
});

bot.on('message', async (msg) => {
  if (msg.text && msg.text.startsWith('/')) return;
  const chatId = msg.chat.id;
  const telegramId = msg.from.id;
  const username = msg.from.username;
  const text = msg.text;
  const user = await getUser(telegramId);
  if (!user) return;

  if (user.current_step === 10) {
    await upsertUser(telegramId, username, { current_step: 11, name: text });
    bot.sendMessage(chatId, `Nice to meet you ${text}! Drop your *email* 👇`, { parse_mode: 'Markdown' });
  } else if (user.current_step === 11) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(text)) {
      bot.sendMessage(chatId, '⚠️ That doesn\'t look right. Try again:');
      return;
    }
    await upsertUser(telegramId, username, { current_step: 1, email: text });
    const freshUser = await getUser(telegramId);
    await supabase.from('waitlist').upsert({
      name: freshUser?.name,
      email: text,
      user_type: freshUser?.user_type,
      wants_beta: true,
      referral: 'Vanguard Telegram Bot',
    }, { onConflict: 'email' });
    bot.sendMessage(chatId, `🎉 *You're in!*\n\n🔗 sarathyv2.vercel.app\n\nWelcome to Sarathy 🌸`, { parse_mode: 'Markdown' });
  }
});

bot.on('callback_query', async (cq) => {
  const chatId = cq.message.chat.id;
  const telegramId = cq.from.id;
  const username = cq.from.username;
  const data = cq.data;
  bot.answerCallbackQuery(cq.id);
  const user = await getUser(telegramId);
  const step = user?.current_step || 1;

  if (step === 2) await step2(chatId, telegramId, username, data);
  else if (step === 3) await step3(chatId, telegramId, username, data);
  else if (step === 4) await step4(chatId, telegramId, username, data);
  else if (step === 5) await step5(chatId, telegramId, username);
  else if (step === 6) await step6(chatId, telegramId, username);
  else if (step === 7) await step7(chatId, telegramId, username, data);
  else if (step === 8) await step8(chatId, telegramId, username, data);
  else if (step === 9) await step9(chatId, telegramId, username, data);
});

console.log('🔥 Vanguard is live and listening...');
