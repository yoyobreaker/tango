#!/usr/bin/env node
/**
 * Daily TV Asahi News scraper & JLPT N3-N2 Japanese study note generator.
 *
 * Usage:
 *   node scripts/fetch-asahi-news.mjs [--dry-run] [--date YYYY-MM-DD] [--force] [--limit 28]
 *
 * Environment variables:
 *   GEMINI_API_KEY  (preferred) + optional GEMINI_MODEL (default: gemini-3.5-flash-lite)
 *   OPENAI_API_KEY  (fallback)  + optional OPENAI_MODEL (default: gpt-4o-mini)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const NEWS_DIR = path.join(ROOT_DIR, 'public', 'data', 'japanese-news');
const INDEX_PATH = path.join(NEWS_DIR, 'index.json');
const HISTORY_PATH = path.join(NEWS_DIR, 'history.json');

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const CATEGORY_SOURCES = [
  { url: 'https://news.tv-asahi.co.jp/news_economy/', category: '経済' },
  { url: 'https://news.tv-asahi.co.jp/news_society/', category: '社会' },
  { url: 'https://news.tv-asahi.co.jp/news_international/', category: '国際' },
  { url: 'https://news.tv-asahi.co.jp/news_politics/', category: '政治' },
];

const EDUCATIONAL_KEYWORDS = [
  '生活',
  '調査',
  '研究',
  'AI',
  '学校',
  '教育',
  '医療',
  '物価',
  '観光',
  '環境',
  '文化',
  '技術',
  '消費',
  '企業',
  '賃上げ',
  'ノーベル',
  '宇宙',
  '気候',
  '少子',
  '高齢',
  '交通',
  '食料',
  '制度',
  '科学',
  '働き方',
];

const VIOLENT_OR_FLASH_KEYWORDS = [
  '【速報】',
  '殺害',
  '刺殺',
  '殺人',
  '遺体',
  '逮捕',
  '容疑',
  '公判',
  '被告',
  '死亡',
  '重体',
  'ひき逃げ',
  '強盗',
  '放火',
];

function getTaipeiDateString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getTaipeiIsoTimestamp() {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(new Date())
    .replace(' ', 'T');
  return `${parts}+08:00`;
}

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    force: false,
    date: getTaipeiDateString(),
    limit: 28,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--force') {
      opts.force = true;
    } else if (arg === '--date' && argv[i + 1]) {
      opts.date = argv[++i];
    } else if (arg === '--limit' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n > 0) opts.limit = Math.floor(n);
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) {
    throw new Error(`Invalid --date value: ${opts.date} (expected YYYY-MM-DD)`);
  }
  return opts;
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(html) {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  );
}

function normalizeTitle(title) {
  return stripTags(title)
    .replace(/<[^>]+>/g, '')
    .replace(/【[^】]*】/g, '')
    .replace(/[\s\u3000「」『』“”"'()（）・、。,.!！?？:：\-—]/g, '')
    .toLowerCase();
}

function buildBigrams(str) {
  const grams = new Set();
  if (str.length < 2) {
    if (str) grams.add(str);
    return grams;
  }
  for (let i = 0; i < str.length - 1; i += 1) {
    grams.add(str.slice(i, i + 2));
  }
  return grams;
}

function bigramJaccard(a, b) {
  const setA = buildBigrams(a);
  const setB = buildBigrams(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const gram of setA) {
    if (setB.has(gram)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'ja,en;q=0.8',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.text();
}

async function readJsonOrDefault(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function parseJsonLdNewsArticle(html) {
  const matches = [
    ...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  ];
  for (const match of matches) {
    try {
      const data = JSON.parse(match[1].trim());
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item && item['@type'] === 'NewsArticle') {
          return {
            headline: typeof item.headline === 'string' ? decodeHtmlEntities(item.headline).trim() : '',
            datePublished: typeof item.datePublished === 'string' ? item.datePublished : '',
          };
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return { headline: '', datePublished: '' };
}

function extractArticleFromHtml(html, url, fallbackCategory) {
  if (html.includes('この記事の掲載期間は終了しました')) {
    return null;
  }

  const maxPageMatch = html.match(/class="[^"]*js-maxpagenum[^"]*"[^>]*>(\d+)</i);
  const maxPages = maxPageMatch ? Number(maxPageMatch[1]) : 1;
  if (maxPages > 1) {
    return null; // Skip multi-page deep features
  }

  const ld = parseJsonLdNewsArticle(html);
  const h1Match = html.match(/<h1[^>]*id="news_title"[^>]*>([\s\S]*?)<\/h1>/i);
  const title = (ld.headline || (h1Match ? stripTags(h1Match[1]) : '')).replace(/\s+/g, ' ').trim();
  if (!title) return null;

  const catMatch = html.match(/<p[^>]*class="news_category"[^>]*>([\s\S]*?)<\/p>/i);
  const category = (catMatch ? stripTags(catMatch[1]).trim() : '') || fallbackCategory;

  const sectionMatch = html.match(/<section[^>]*id="section-1"[^>]*>([\s\S]*?)<\/section>/i);
  const bodyRoot =
    sectionMatch?.[1] ||
    html.match(/<div[^>]*id="news_body"[^>]*>([\s\S]*?)<\/div>\s*<\/section>/i)?.[1] ||
    '';
  if (!bodyRoot) return null;

  const rawParagraphs = [...bodyRoot.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) =>
    stripTags(m[1])
      .replace(/[ \t\u3000]+/g, ' ')
      .replace(/\n[ \t]+/g, '\n')
      .trim()
  );

  // Split any internal double-newlines created from <br><br> inside a single <p>
  const paragraphs = rawParagraphs
    .flatMap((p) => p.split(/\n{2,}/))
    .map((p) => p.replace(/\n+/g, '').trim())
    .filter((p) => {
      if (!p) return false;
      if (/^（[「『][^）]+放送分より）$/.test(p)) return false;
      return true;
    });

  if (paragraphs.length === 0) return null;
  const body = paragraphs.join('\n\n');
  const charCount = body.replace(/\s+/g, '').length;

  return {
    url,
    title,
    normalizedTitle: normalizeTitle(title),
    category,
    publishedAt: ld.datePublished || new Date().toISOString(),
    body,
    paragraphs,
    charCount,
  };
}

function scoreCandidate(article) {
  let score = 0;

  if (article.charCount >= 300 && article.charCount <= 600) {
    score += 45;
    score += Math.max(0, 10 - Math.abs(article.charCount - 440) / 20);
  } else if (article.charCount >= 200 && article.charCount <= 800) {
    score += 12;
  }

  if (article.category === '経済' || article.category === '社会') score += 18;
  else if (article.category === '国際') score += 12;
  else if (article.category === '政治') score += 6;

  const fullText = `${article.title}\n${article.body}`;
  let eduHits = 0;
  for (const kw of EDUCATIONAL_KEYWORDS) {
    if (fullText.includes(kw)) eduHits += 1;
  }
  score += Math.min(24, eduHits * 8);

  for (const kw of VIOLENT_OR_FLASH_KEYWORDS) {
    if (fullText.includes(kw)) {
      score -= 28;
    }
  }

  if (article.paragraphs.length >= 3 && article.paragraphs.length <= 10) {
    score += 8;
  }

  return Number(score.toFixed(1));
}

async function discoverCandidateLinks(limit) {
  const standardLinks = [];
  const secondaryLinks = [];
  const seenUrls = new Set();

  for (const src of CATEGORY_SOURCES) {
    try {
      const html = await fetchText(src.url);
      const matches = html.match(/\/news_[a-z_]+\/articles\/(?:000|900)\d+\.html/g) || [];
      for (const rel of matches) {
        const fullUrl = `https://news.tv-asahi.co.jp${rel}`;
        if (seenUrls.has(fullUrl)) continue;
        seenUrls.add(fullUrl);
        const item = { url: fullUrl, category: src.category };
        if (rel.includes('/articles/000')) {
          standardLinks.push(item);
        } else {
          secondaryLinks.push(item);
        }
      }
    } catch (err) {
      console.warn(`[warn] Failed to load category ${src.url}: ${err.message}`);
    }
  }

  return [...standardLinks, ...secondaryLinks].slice(0, limit);
}

function isDuplicateEvent(article, history) {
  const seenUrls = new Set(Array.isArray(history.urls) ? history.urls : []);
  if (seenUrls.has(article.url)) {
    return 'already in history.urls';
  }
  const records = Array.isArray(history.records) ? history.records : [];
  for (const rec of records) {
    const prevNorm = rec.normalized_title || normalizeTitle(rec.title_plain || '');
    if (!prevNorm) continue;
    const sim = bigramJaccard(article.normalizedTitle, prevNorm);
    if (sim >= 0.45) {
      return `similar title (jaccard=${sim.toFixed(2)}) to ${rec.date}`;
    }
  }
  return null;
}

function buildLlmPrompt(article, targetDate) {
  return `あなたは日本の報道記事を台湾人学習者向けに分かりやすく解説する専門の日本語教師です。
以下のテレビ朝日ニュース記事をもとに、JLPT N3〜N2 学習者向けの「每日新聞精讀」学習ノートを厳密な JSON 形式で作成してください。

【元記事データ】
- date: ${targetDate}
- url: ${article.url}
- category: ${article.category}
- original_title: ${article.title}
- original_body:
${article.body}

【厳守する出力ルール】
1. 出力は有効な JSON オブジェクトのみ（Markdown のコードブロック記法 \`\`\`json 等は不要）。
2. 次のキーをすべて含めること：
   - "title": 元記事のタイトルの全漢字に <ruby>漢字<rt>かんじ</rt></ruby> を付けた文字列。送り仮名は <rt> に入れないこと（例：<ruby>明<rt>あか</rt></ruby>るい）。
   - "url": "${article.url}"（そのまま使用）
   - "date": "${targetDate}"（そのまま使用）
   - "category": "${article.category}"
   - "published_at": "${article.publishedAt}"
   - "char_count": ${article.charCount}
   - "jlpt_level": "N3–N2"
   - "content_jp": 元記事の本文を改行（\\n\\n）を保ったまま、すべての漢字に正確な <ruby>漢字<rt>かんじ</rt></ruby> ふりがなを付けた文字列。原文の意味や文構造を変えないこと。
   - "content_zh": 自然で読みやすい台湾向けの繁體中文訳（段落ごとに \\n\\n で区切る）。
   - "vocabulary": 本文から JLPT N3〜N1 レベルの重要な生難語・ニュース頻出語を **8〜12語** 選び、各要素に次のキーを含める：
     - "word": 見出し語（漢字・表記そのまま）
     - "reading": ひらがな／カタカナの読み方
     - "pos": 品詞（繁體中文または一般的な表記。例："名詞"、"動詞（する）"、"な形容詞"、"副詞"）
     - "meaning_zh": 繁體中文の意味
     - "context_sentence": 本文から抜粋した原文の例文（ふりがなタグなし・プレーンテキスト）
   - "grammar": 本文に実際に登場する重要な日本語文型を **3〜5個** 選び、各要素に次のキーを含める：
     - "pattern": 文型（例："〜によると"、"〜ものの"）
     - "connection": 接続方式（例："名詞 ＋ によると"）
     - "meaning_zh": 繁體中文の意味
     - "example_from_text": 本文中の実際の文（ふりがなタグなし・プレーンテキスト）
     - "explanation_zh": 繁體中文での詳しい用法・ニュアンス解説（台湾人学習者向け）`;
}

function stripJsonCodeFences(text) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

const DEFAULT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
];

async function callGeminiJson(prompt) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const candidateModels = Array.from(
    new Set([process.env.GEMINI_MODEL?.trim(), ...DEFAULT_GEMINI_MODELS].filter(Boolean))
  );

  let lastError = null;
  for (const model of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    });

    if (res.status === 404) {
      const errText = await res.text();
      console.warn(`[warn] Gemini model "${model}" unavailable (HTTP 404), trying fallback...`);
      lastError = new Error(`Gemini API HTTP 404 (${model}): ${errText.slice(0, 300)}`);
      continue;
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API HTTP ${res.status} (${model}): ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error(`Gemini API (${model}) returned empty content`);
    }
    return JSON.parse(stripJsonCodeFences(rawText));
  }

  throw lastError ?? new Error('All Gemini models returned HTTP 404');
}

async function callOpenAiJson(prompt) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You are an expert Japanese language teacher. Return strict valid JSON only.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const rawText = data?.choices?.[0]?.message?.content;
  if (!rawText) {
    throw new Error('OpenAI API returned empty content');
  }
  return JSON.parse(stripJsonCodeFences(rawText));
}

function validateGeneratedNote(note, article, targetDate) {
  const errors = [];
  if (!note || typeof note !== 'object') {
    return ['Output is not an object'];
  }
  if (typeof note.title !== 'string' || !note.title.includes('<ruby>')) {
    errors.push('title must be a string containing <ruby> furigana annotations');
  }
  if (typeof note.content_jp !== 'string' || !note.content_jp.includes('<ruby>')) {
    errors.push('content_jp must be a string containing <ruby> furigana annotations');
  }
  if (typeof note.content_zh !== 'string' || note.content_zh.trim().length < 30) {
    errors.push('content_zh must be a fluent Traditional Chinese translation');
  }
  if (!Array.isArray(note.vocabulary) || note.vocabulary.length < 8 || note.vocabulary.length > 12) {
    errors.push(`vocabulary must contain 8-12 items (got ${note.vocabulary?.length ?? 0})`);
  } else {
    note.vocabulary.forEach((v, idx) => {
      if (!v || !v.word || !v.reading || !v.pos || !v.meaning_zh || !v.context_sentence) {
        errors.push(`vocabulary[${idx}] missing required fields`);
      }
    });
  }
  if (!Array.isArray(note.grammar) || note.grammar.length < 3 || note.grammar.length > 5) {
    errors.push(`grammar must contain 3-5 items (got ${note.grammar?.length ?? 0})`);
  } else {
    note.grammar.forEach((g, idx) => {
      if (!g || !g.pattern || !g.connection || !g.meaning_zh || !g.example_from_text || !g.explanation_zh) {
        errors.push(`grammar[${idx}] missing required fields`);
      }
    });
  }

  if (errors.length === 0) {
    // Enforce exact metadata from scraper
    note.url = article.url;
    note.date = targetDate;
    note.category = article.category;
    note.published_at = article.publishedAt;
    note.char_count = article.charCount;
    note.jlpt_level = note.jlpt_level || 'N3–N2';
  }
  return errors;
}

async function generateStructuredNote(article, targetDate) {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAi = Boolean(process.env.OPENAI_API_KEY?.trim());
  if (!hasGemini && !hasOpenAi) {
    throw new Error(
      'Missing LLM API key. Set GEMINI_API_KEY (recommended) or OPENAI_API_KEY before running without --dry-run.'
    );
  }

  let prompt = buildLlmPrompt(article, targetDate);
  let lastErrors = [];

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const rawNote = hasGemini ? await callGeminiJson(prompt) : await callOpenAiJson(prompt);
    const errors = validateGeneratedNote(rawNote, article, targetDate);
    if (errors.length === 0) {
      return rawNote;
    }
    lastErrors = errors;
    console.warn(`[warn] LLM attempt ${attempt} validation failed: ${errors.join('; ')}`);
    prompt += `\n\n【修正指示】前回の出力は次の不備がありましたので必ず修正してください：${errors.join('、')}`;
  }

  throw new Error(`LLM output failed validation after 2 attempts: ${lastErrors.join('; ')}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await fs.mkdir(NEWS_DIR, { recursive: true });

  const targetFilePath = path.join(NEWS_DIR, `${opts.date}.json`);
  if (!opts.dryRun && !opts.force) {
    try {
      await fs.access(targetFilePath);
      console.log(`[skip] ${targetFilePath} already exists. Pass --force to regenerate.`);
      return;
    } catch {
      // File does not exist yet
    }
  }

  const history = await readJsonOrDefault(HISTORY_PATH, {
    updatedAt: '',
    urls: [],
    records: [],
  });

  console.log(`[fetch] Scanning TV Asahi News categories (limit=${opts.limit})...`);
  const linkCandidates = await discoverCandidateLinks(opts.limit);
  console.log(`[fetch] Discovered ${linkCandidates.length} candidate URLs.`);

  const evaluated = [];
  const rejected = [];

  for (const item of linkCandidates) {
    if (Array.isArray(history.urls) && history.urls.includes(item.url)) {
      rejected.push({ url: item.url, reason: 'duplicate URL in history.json' });
      continue;
    }
    try {
      const html = await fetchText(item.url);
      const parsed = extractArticleFromHtml(html, item.url, item.category);
      if (!parsed) {
        rejected.push({ url: item.url, reason: 'expired / multi-page / empty body' });
        continue;
      }
      if (parsed.charCount < 200 || parsed.charCount > 800) {
        rejected.push({ url: item.url, reason: `charCount=${parsed.charCount} out of 200..800` });
        continue;
      }
      const dupReason = isDuplicateEvent(parsed, history);
      if (dupReason) {
        rejected.push({ url: item.url, reason: dupReason });
        continue;
      }
      const score = scoreCandidate(parsed);
      evaluated.push({ ...parsed, score });
    } catch (err) {
      rejected.push({ url: item.url, reason: err.message });
    }
  }

  evaluated.sort((a, b) => {
    const aPreferred = a.charCount >= 300 && a.charCount <= 600 ? 1 : 0;
    const bPreferred = b.charCount >= 300 && b.charCount <= 600 ? 1 : 0;
    if (aPreferred !== bPreferred) return bPreferred - aPreferred;
    return b.score - a.score;
  });

  if (evaluated.length === 0) {
    throw new Error(
      `No eligible TV Asahi articles found today (checked ${linkCandidates.length} links; rejections=${rejected.length}).`
    );
  }

  const selected = evaluated[0];
  console.log(
    `[select] ${selected.date || opts.date} | [${selected.category}] (${selected.charCount} chars, score=${selected.score}) ${selected.title}`
  );
  console.log(`[select] URL: ${selected.url}`);

  if (opts.dryRun) {
    console.log('\n[dry-run] Eligible candidates:', evaluated.length, '| Rejected:', rejected.length);
    console.log('[dry-run] Top 3 candidates:');
    evaluated.slice(0, 3).forEach((c, idx) => {
      console.log(`  ${idx + 1}. [${c.category}] (${c.charCount}ch, score=${c.score}) ${c.title}`);
    });
    console.log('\n[dry-run] Selected body preview:\n' + selected.body);
    return;
  }

  console.log('[llm] Generating furigana, translation, vocabulary, and grammar notes...');
  const generated = await generateStructuredNote(selected, opts.date);

  await fs.writeFile(targetFilePath, JSON.stringify(generated, null, 2) + '\n', 'utf8');

  const timestamp = getTaipeiIsoTimestamp();
  const currentIndex = await readJsonOrDefault(INDEX_PATH, { updatedAt: timestamp, articles: [] });
  const existingArticles = Array.isArray(currentIndex.articles) ? currentIndex.articles : [];
  const filteredArticles = existingArticles.filter((a) => a.date !== opts.date);
  filteredArticles.unshift({
    date: opts.date,
    title: generated.title,
    title_plain: selected.title,
    url: selected.url,
    category: selected.category,
    char_count: selected.charCount,
    jlpt_level: generated.jlpt_level || 'N3–N2',
    file: `${opts.date}.json`,
  });
  filteredArticles.sort((a, b) => b.date.localeCompare(a.date));

  await fs.writeFile(
    INDEX_PATH,
    JSON.stringify({ updatedAt: timestamp, articles: filteredArticles }, null, 2) + '\n',
    'utf8'
  );

  const nextUrls = Array.from(new Set([...(history.urls || []), selected.url]));
  const nextRecords = [...(history.records || []).filter((r) => r.url !== selected.url), {
    date: opts.date,
    url: selected.url,
    title_plain: selected.title,
    normalized_title: selected.normalizedTitle,
  }];

  await fs.writeFile(
    HISTORY_PATH,
    JSON.stringify({ updatedAt: timestamp, urls: nextUrls, records: nextRecords }, null, 2) + '\n',
    'utf8'
  );

  console.log(
    `[done] Wrote ${targetFilePath} (vocab=${generated.vocabulary.length}, grammar=${generated.grammar.length}) and updated index.json & history.json.`
  );
}

main().catch((err) => {
  console.error('[error]', err instanceof Error ? err.message : err);
  process.exit(1);
});
