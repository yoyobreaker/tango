#!/usr/bin/env node
/**
 * Send a structured Discord Embed notification for a published Daily French Topic Article.
 *
 * Usage:
 *   DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/..." node scripts/notify-discord-french.mjs [--date YYYY-MM-DD] [--site-url https://...] [--optional] [--dry-run]
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ARTICLES_DIR = path.join(ROOT_DIR, 'public', 'data', 'french-articles');
const DEFAULT_SITE_URL = 'https://inquisitive-biscotti-ecfdac.netlify.app';

function getTaipeiDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getTaipeiTimeString(date = new Date()) {
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

function parseArgs(argv) {
  const opts = {
    date: getTaipeiDateKey(),
    siteUrl: process.env.SITE_URL || DEFAULT_SITE_URL,
    optional: false,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--date' && argv[i + 1]) {
      opts.date = argv[++i];
    } else if (arg === '--site-url' && argv[i + 1]) {
      opts.siteUrl = argv[++i];
    } else if (arg === '--optional') {
      opts.optional = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    }
  }
  return opts;
}

function formatFrenchDisplayWord(item) {
  const word = String(item?.word || '').trim();
  const article = String(item?.article || '').trim();
  if (!article) return word;
  if (article.endsWith("'") || article.endsWith('’')) {
    return `${article}${word}`;
  }
  return `${article} ${word}`;
}

function truncateText(str, maxLen) {
  const normalized = String(str || '').trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1)}…`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) {
    throw new Error(`Invalid --date format: ${opts.date}`);
  }

  const webhookUrl = (process.env.DISCORD_WEBHOOK_URL || '').trim();
  if (!opts.dryRun && !webhookUrl) {
    if (opts.optional) {
      console.log('[discord] DISCORD_WEBHOOK_URL not set; skipping notification.');
      return;
    }
    throw new Error('Missing DISCORD_WEBHOOK_URL environment variable.');
  }

  const articlePath = path.join(ARTICLES_DIR, `${opts.date}.json`);
  const raw = await fs.readFile(articlePath, 'utf8');
  const article = JSON.parse(raw);

  const zhParagraphs = String(article.content_zh || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const zhSummary = truncateText(zhParagraphs.slice(0, 2).join('\n\n'), 320);

  const vocab = Array.isArray(article.vocabulary) ? article.vocabulary : [];
  const vocabPreview = vocab
    .slice(0, 5)
    .map((v) => {
      const displayWord = formatFrenchDisplayWord(v);
      const phonetic = v.phonetic ? ` ${v.phonetic}` : '';
      return `• **${displayWord}**${phonetic} — ${v.meaning_zh}`;
    })
    .join('\n');

  const grammar = Array.isArray(article.grammar) ? article.grammar : [];
  const grammarPreview = grammar
    .slice(0, 4)
    .map((g) => `• **${g.pattern}** — ${g.meaning_zh}`)
    .join('\n');

  const discussionValue = article.discussion_question_fr
    ? truncateText(
        `${article.discussion_question_fr}${
          article.discussion_question_zh ? `\n${article.discussion_question_zh}` : ''
        }`,
        500
      )
    : '';

  const topicMeta = `議題：${article.topic || '日常議題'}${
    article.topic_fr ? `（${article.topic_fr}）` : ''
  }`;

  const payload = {
    username: 'Trilingo 每日法文議題',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `🇫🇷 每日法文議題精讀（${article.date || opts.date}）`,
        url: opts.siteUrl,
        color: 0xff2d55,
        description: `**${article.title_fr}**\n${article.title_zh || ''}\n${topicMeta} · 詞數：${article.word_count || '—'} 詞 · 難度：${article.cefr_level || 'A1–A2'}`,
        fields: [
          {
            name: '🇹🇼 中文重點摘要',
            value: zhSummary || '詳見 Trilingo 每日法文議題頁面',
          },
          ...(vocabPreview
            ? [
                {
                  name: `📚 本日摘取單字（前 5 / 共 ${vocab.length} 個）`,
                  value: truncateText(vocabPreview, 1000),
                },
              ]
            : []),
          ...(grammarPreview
            ? [
                {
                  name: `📖 實用表達與文法（共 ${grammar.length} 個）`,
                  value: truncateText(grammarPreview, 1000),
                },
              ]
            : []),
          ...(discussionValue
            ? [
                {
                  name: '💬 今日議題思考',
                  value: discussionValue,
                },
              ]
            : []),
          {
            name: '🔗 開始今日學習',
            value: `[前往 Trilingo 精讀與摘字](${opts.siteUrl})`,
          },
        ],
        footer: {
          text: 'Trilingo 每日自動推播 · 07:55 台灣時間',
        },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  if (opts.dryRun) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const targetUrl = `${webhookUrl}${webhookUrl.includes('?') ? '&' : '?'}wait=true`;
  const res = await fetch(targetUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const responseText = await res.text();
  if (!res.ok) {
    throw new Error(`Discord webhook HTTP ${res.status}: ${responseText.slice(0, 300)}`);
  }
  const data = JSON.parse(responseText);
  console.log(
    `[discord] Sent (${getTaipeiTimeString()} Asia/Taipei) HTTP ${res.status} id: ${data.id} channel_id: ${data.channel_id}`
  );
}

main().catch((err) => {
  console.error('[discord-error]', err instanceof Error ? err.message : err);
  process.exit(1);
});
