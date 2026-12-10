#!/usr/bin/env node
/**
 * Send a structured Discord Embed notification for a published Daily TV Asahi Japanese News article.
 *
 * Usage:
 *   DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/..." node scripts/notify-discord-news.mjs [--date YYYY-MM-DD] [--site-url https://...] [--optional] [--dry-run]
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const NEWS_DIR = path.join(ROOT_DIR, 'public', 'data', 'japanese-news');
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

  for (let i = 0; i < argv.length; i++) {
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

function stripRuby(str = '') {
  return String(str)
    .replace(/<rp>[\s\S]*?<\/rp>/gi, '')
    .replace(/<rt>[\s\S]*?<\/rt>/gi, '')
    .replace(/<\/?ruby>/gi, '')
    .trim();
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

  const articlePath = path.join(NEWS_DIR, `${opts.date}.json`);
  const raw = await fs.readFile(articlePath, 'utf8');
  const article = JSON.parse(raw);

  const plainTitle = stripRuby(article.title);
  const zhParagraphs = String(article.content_zh || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const zhSummary = truncateText(zhParagraphs.slice(0, 2).join('\n\n'), 320);

  const vocab = Array.isArray(article.vocabulary) ? article.vocabulary : [];
  const vocabPreview = vocab
    .slice(0, 5)
    .map((v) => `• **${v.word}**（${v.reading}）— ${v.meaning_zh}`)
    .join('\n');

  const grammar = Array.isArray(article.grammar) ? article.grammar : [];
  const grammarPreview = grammar
    .slice(0, 4)
    .map((g) => `• **${g.pattern}** — ${g.meaning_zh}`)
    .join('\n');

  const payload = {
    username: 'Trilingo 每日朝日新聞',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `📰 每日朝日新聞精讀（${article.date || opts.date}）`,
        url: opts.siteUrl,
        color: 0xff9500,
        description: `**${plainTitle}**\n分類：${article.category || '総合'} · 字數：${article.char_count || '—'} 字 · 難度：${article.jlpt_level || 'N3–N2'}`,
        fields: [
          {
            name: '🇹🇼 中文重點摘要',
            value: zhSummary || '詳見 Trilingo 每日新聞頁面',
          },
          ...(vocabPreview
            ? [
                {
                  name: `📚 本日精選單字（前 5 / 共 ${vocab.length} 個）`,
                  value: truncateText(vocabPreview, 1000),
                },
              ]
            : []),
          ...(grammarPreview
            ? [
                {
                  name: `📖 核心文法（共 ${grammar.length} 個）`,
                  value: truncateText(grammarPreview, 1000),
                },
              ]
            : []),
          {
            name: '🔗 開始今日學習',
            value: `[前往 Trilingo 精讀與 Shadowing](${opts.siteUrl}) · [朝日新聞原文](${article.url})`,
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
