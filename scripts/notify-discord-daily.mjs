#!/usr/bin/env node
/**
 * Send ONE combined daily Discord Embed containing both the Japanese news article
 * and the French topic article — each with a target-language summary, 1 representative
 * vocabulary word, and direct deep-link URLs to Trilingo.
 *
 * Usage:
 *   DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/..." node scripts/notify-discord-daily.mjs [--date YYYY-MM-DD] [--site-url https://...] [--optional] [--dry-run]
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const JA_NEWS_DIR = path.join(ROOT_DIR, 'public', 'data', 'japanese-news');
const FR_ARTICLES_DIR = path.join(ROOT_DIR, 'public', 'data', 'french-articles');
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
    siteUrl: (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, ''),
    optional: false,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--date' && argv[i + 1]) {
      opts.date = argv[++i];
    } else if (arg === '--site-url' && argv[i + 1]) {
      opts.siteUrl = argv[++i].replace(/\/+$/, '');
    } else if (arg === '--optional') {
      opts.optional = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    }
  }
  return opts;
}

async function readJsonIfExists(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

function stripRuby(str = '') {
  return String(str)
    .replace(/<rp>[\s\S]*?<\/rp>/gi, '')
    .replace(/<rt>[\s\S]*?<\/rt>/gi, '')
    .replace(/<\/?ruby>/gi, '')
    .trim();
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

function extractTargetLangSummary(text, lang, maxLen) {
  const cleaned = stripRuby(text);
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return '';

  const firstPara = paragraphs[0];
  const candidate =
    firstPara.length < Math.floor(maxLen * 0.45) && paragraphs[1]
      ? `${firstPara} ${paragraphs[1]}`
      : firstPara;

  if (candidate.length <= maxLen) return candidate;

  if (lang === 'ja') {
    const firstSentenceEnd = candidate.indexOf('。');
    if (firstSentenceEnd > 0 && firstSentenceEnd + 1 <= maxLen) {
      return candidate.slice(0, firstSentenceEnd + 1);
    }
    return `${candidate.slice(0, maxLen - 1)}…`;
  }

  // French: try keeping 1-2 complete sentences within maxLen, else break at word boundary
  const sentenceMatches = candidate.match(/[^.!?]+[.!?]+/g);
  if (sentenceMatches && sentenceMatches.length > 0) {
    let acc = '';
    for (const s of sentenceMatches) {
      const next = acc ? `${acc} ${s.trim()}` : s.trim();
      if (next.length <= maxLen) {
        acc = next;
      } else {
        break;
      }
    }
    if (acc) return acc;
  }

  const slice = candidate.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pickRepresentativeWord(article, lang) {
  const vocab = Array.isArray(article?.vocabulary) ? article.vocabulary : [];
  if (vocab.length === 0) return null;

  if (lang === 'ja') {
    const plainTitle = stripRuby(article.title || '');
    const firstPara = stripRuby(article.content_jp || '').split(/\n{2,}/)[0] || '';
    const leadText = `${plainTitle}\n${firstPara}`;
    const matched = vocab.find((v) => v?.word && leadText.includes(String(v.word).trim()));
    return matched || vocab[0];
  }

  const firstPara = String(article.content_fr || '').split(/\n{2,}/)[0] || '';
  const leadText = `${article.title_fr || ''}\n${firstPara}`;
  const matched = vocab.find((v) => {
    const forms = [
      ...(Array.isArray(v?.surface_forms) ? v.surface_forms : []),
      v?.word,
    ]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    return forms.some((f) =>
      new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(f)}(?![\\p{L}\\p{N}])`, 'iu').test(leadText)
    );
  });
  return matched || vocab[0];
}

function buildJapaneseField(article, date, siteUrl) {
  const plainTitle = stripRuby(article.title || '');
  const summaryJp = extractTargetLangSummary(article.content_jp || '', 'ja', 120);
  const repWord = pickRepresentativeWord(article, 'ja');
  const wordLine = repWord
    ? `代表單字：**${repWord.word}**（${repWord.reading}）— ${repWord.meaning_zh}`
    : '';
  const deepLink = `${siteUrl}/?lang=ja&mode=news&date=${date}`;
  const linkLine = article.url
    ? `🔗 [前往日文精讀](${deepLink}) · [朝日原文](${article.url})`
    : `🔗 [前往日文精讀](${deepLink})`;

  return {
    name: `🇯🇵 日文｜${plainTitle}`,
    value: [summaryJp, wordLine, linkLine].filter(Boolean).join('\n'),
  };
}

function buildFrenchField(article, date, siteUrl) {
  const summaryFr = extractTargetLangSummary(article.content_fr || '', 'fr', 220);
  const repWord = pickRepresentativeWord(article, 'fr');
  const wordLine = repWord
    ? `代表單字：**${formatFrenchDisplayWord(repWord)}**${
        repWord.phonetic ? ` \`${repWord.phonetic}\`` : ''
      } — ${repWord.meaning_zh}`
    : '';
  const deepLink = `${siteUrl}/?lang=fr&mode=articles&date=${date}`;
  const linkLine = `🔗 [前往法文精讀](${deepLink})`;

  return {
    name: `🇫🇷 法文｜${article.title_fr}（${article.topic}）`,
    value: [summaryFr, wordLine, linkLine].filter(Boolean).join('\n'),
  };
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

  const [jaArticle, frArticle] = await Promise.all([
    readJsonIfExists(path.join(JA_NEWS_DIR, `${opts.date}.json`)),
    readJsonIfExists(path.join(FR_ARTICLES_DIR, `${opts.date}.json`)),
  ]);

  if (!jaArticle && !frArticle) {
    throw new Error(`No Japanese or French article found for ${opts.date}.`);
  }

  const fields = [];
  if (jaArticle) {
    fields.push(buildJapaneseField(jaArticle, opts.date, opts.siteUrl));
  }
  if (frArticle) {
    fields.push(buildFrenchField(frArticle, opts.date, opts.siteUrl));
  }

  const payload = {
    username: 'Trilingo 每日雙語精讀',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `📖 Trilingo 今日雙語精讀（${opts.date}）`,
        url: opts.siteUrl,
        color: 0x007aff,
        fields,
        footer: {
          text: 'Trilingo 每日雙語推播 · 07:55 台灣時間',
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
