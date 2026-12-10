#!/usr/bin/env node
/**
 * Daily CEFR A1-A2 French topic article & extracted vocabulary note generator.
 *
 * Usage:
 *   node scripts/generate-french-article.mjs [--dry-run] [--date YYYY-MM-DD] [--force] [--topic "..."]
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
const ARTICLES_DIR = path.join(ROOT_DIR, 'public', 'data', 'french-articles');
const INDEX_PATH = path.join(ARTICLES_DIR, 'index.json');
const HISTORY_PATH = path.join(ARTICLES_DIR, 'history.json');

const TOPIC_POOL = [
  { topic: '城市綠能交通', topic_fr: 'Mobilité douce', angle: '騎單車與大眾運輸通勤' },
  { topic: '數位生活平衡', topic_fr: 'Vie numérique', angle: '晚上遠離螢幕與通知' },
  { topic: '飲食與環保', topic_fr: 'Alimentation durable', angle: '購買在地與當季食材' },
  { topic: '咖啡館文化', topic_fr: 'Culture du café', angle: '法式咖啡館的日常社交與休息時光' },
  { topic: '遠距工作與彈性生活', topic_fr: 'Télétravail', angle: '在家工作的時間安排與好處' },
  { topic: '垃圾減量與回收', topic_fr: 'Zéro déchet', angle: '減少塑膠袋與隨身環保袋習慣' },
  { topic: '紙本閱讀習慣', topic_fr: 'Plaisir de lire', angle: '睡前或通勤時閱讀小說或雜誌' },
  { topic: '週末傳統市集', topic_fr: 'Marché du week-end', angle: '在社區市集挑選麵包、起司與水果' },
  { topic: '居家節能省電', topic_fr: 'Économie d’énergie', angle: '隨手關燈、調整暖氣與節約用水' },
  { topic: '睡眠與身心健康', topic_fr: 'Sommeil et santé', angle: '規律作息讓白天更有精神' },
  { topic: '城市公共運輸', topic_fr: 'Transports en commun', angle: '搭地鐵、公車與輕軌的日常便利' },
  { topic: '物品維修與二手好物', topic_fr: 'Réparer et réutiliser', angle: '修好舊物或逛二手市集取代立刻買新' },
  { topic: '慢步調旅行', topic_fr: 'Voyage lent', angle: '搭火車探索小鎮與體驗當地生活' },
  { topic: '城市公園與綠地', topic_fr: 'Espaces verts', angle: '午休或週末去公園散步放鬆' },
  { topic: '社群媒體與真實交流', topic_fr: 'Réseaux et rencontres', angle: '與朋友面對面聊天比按讚更重要' },
  { topic: '自家下廚的樂趣', topic_fr: 'Cuisiner à la maison', angle: '自己準備簡單健康又省錢的晚餐' },
  { topic: '日常散步與運動', topic_fr: 'Sport au quotidien', angle: '每天走路三十分鐘保持活力' },
  { topic: '城市裡的寵物陪伴', topic_fr: 'Animaux en ville', angle: '養狗或養貓帶來的日常責任與陪伴' },
  { topic: '免費博物館與藝術', topic_fr: 'Musées et culture', angle: '週末免費參觀美術館與展覽' },
  { topic: '社區志工與互助', topic_fr: 'Entraide locale', angle: '鄰居之間分享工具或參與社區活動' },
  { topic: '季節變化與天氣', topic_fr: 'Saisons et météo', angle: '四季更替對衣著與心情的影響' },
  { topic: '簡單生活與斷捨離', topic_fr: 'Vie minimaliste', angle: '整理房間、只保留真正需要的物品' },
  { topic: 'AI 與語言學習', topic_fr: 'Apprendre avec l’IA', angle: '善用科技工具但保持天天開口練習' },
  { topic: '跨文化交流', topic_fr: 'Échanges culturels', angle: '透過料理、電影和旅行認識不同文化' },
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
    topic: '',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--force') {
      opts.force = true;
    } else if (arg === '--date' && argv[i + 1]) {
      opts.date = argv[++i];
    } else if (arg === '--topic' && argv[i + 1]) {
      opts.topic = argv[++i].trim();
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) {
    throw new Error(`Invalid --date value: ${opts.date} (expected YYYY-MM-DD)`);
  }
  return opts;
}

async function readJsonOrDefault(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function countFrenchWords(text) {
  const tokens = String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return tokens.length;
}

function pickTopic(history, customTopic) {
  if (customTopic) {
    const matched = TOPIC_POOL.find(
      (t) =>
        t.topic.toLowerCase() === customTopic.toLowerCase() ||
        t.topic_fr.toLowerCase() === customTopic.toLowerCase()
    );
    return (
      matched ?? {
        topic: customTopic,
        topic_fr: 'Sujet du jour',
        angle: customTopic,
      }
    );
  }

  const records = Array.isArray(history.records) ? history.records : [];
  const usedTopics = new Set(records.map((r) => r.topic));
  const unused = TOPIC_POOL.filter((t) => !usedTopics.has(t.topic));
  if (unused.length > 0) {
    return unused[0];
  }

  // All topics have been used at least once; pick the least recently used topic
  const lastUsedIndexByTopic = new Map();
  records.forEach((rec, idx) => {
    lastUsedIndexByTopic.set(rec.topic, idx);
  });
  return [...TOPIC_POOL].sort(
    (a, b) => (lastUsedIndexByTopic.get(a.topic) ?? -1) - (lastUsedIndexByTopic.get(b.topic) ?? -1)
  )[0];
}

function stripJsonCodeFences(text) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function buildLlmPrompt(topicInfo, targetDate, history) {
  const records = Array.isArray(history.records) ? history.records : [];
  const recentRecords = records.slice(-10);
  const recentTitles = recentRecords.map((r) => `${r.date}: ${r.title_fr}`).join(' | ');
  const recentWords = Array.from(
    new Set(recentRecords.flatMap((r) => (Array.isArray(r.words) ? r.words : [])))
  ).slice(-45);

  return `你是一位專為台灣法語初學者設計教材的法文老師，請用「議題式閱讀＋從文章摘取單字」的方式，為學習者撰寫一篇 CEFR A1–A2 等級的今日法文短文與學習筆記，並以嚴格的 JSON 格式輸出。

【今日指定議題】
- date: ${targetDate}
- topic (繁體中文標籤): ${topicInfo.topic}
- topic_fr (法文主題分類): ${topicInfo.topic_fr}
- angle (文章切入角度): ${topicInfo.angle}

【避開重複（最近已出過的文章與單字）】
- recent_titles: ${recentTitles || '無'}
- avoid_words (盡量避開重複當成主打生字): ${recentWords.join(', ') || '無'}

【嚴守輸出規則】
1. 僅回傳單一有效 JSON 物件，不要任何 Markdown code fence（例如 \`\`\`json）。
2. JSON 必須包含以下鍵值：
   - "date": "${targetDate}"
   - "topic": "${topicInfo.topic}"
   - "topic_fr": "${topicInfo.topic_fr}"
   - "cefr_level": "A1–A2"
   - "title_fr": 自然簡短的法文標題（4–8 字）
   - "title_zh": 繁體中文標題
   - "word_count": 整數，法文內文的詞數
   - "content_fr": 一篇 **100–155 個法文單字**、分成 **3 個短段落**（段落之間以 "\\n\\n" 分隔）的簡單法文議題文章。句子簡潔自然（A1–A2 現在式為主、適量 passé composé / futur proche 或常用連接詞）。
   - "content_zh": 自然流暢的台灣繁體中文翻譯（同樣 3 段，以 "\\n\\n" 分隔）。
   - "discussion_question_fr": 1 句簡單的法文開放式思考題（A1–A2）。
   - "discussion_question_zh": 該思考題的繁體中文翻譯。
   - "vocabulary": 從 \`content_fr\` 中精選 **8–10 個** 最實用的 A1–A2 核心單字（名詞、動詞、形容詞或高頻片語），每個項目必須包含：
     - "word": 詞彙原型（例如名詞用單數、動詞用原形；若為不可分割複數片語可保留如 "réseaux sociaux"）。**注意：word 不要包含冠詞 le/la/l'**。
     - "article": 名詞請填定冠詞 "le"、"la"、"l'" 或 "les"；非名詞（動詞、形容詞等）可省略或留空字串。
     - "gender": 必須為 "m"（陽性名詞）、"f"（陰性名詞）或 "none"（動詞／形容詞／副詞等）。
     - "pos": 法文詞性縮寫（如 "n.m."、"n.f."、"v.tr."、"v.intr."、"adj."）。
     - "phonetic": 準確的 IPA 音標（例如 "/tʁa.ʒɛ/"）。
     - "meaning_zh": 繁體中文釋義。
     - "context_sentence": 直接從 \`content_fr\` 原封不動摘錄包含該字（或其變化形）的完整句子。
     - "context_sentence_zh": 該句的繁體中文翻譯。
     - "surface_forms": 陣列，列出該字在文章與 \`context_sentence\` 中實際出現的字形（例如 ["habitants", "habitant"] 或 ["coûtent", "coûter"]）。
   - "grammar": 從本文實際出現的句子中挑選 **2–4 個** A1–A2 實用表達或基礎文法，每項包含：
     - "pattern": 句型名稱（繁體中文＋法文關鍵詞）
     - "structure": 結構公式
     - "meaning_zh": 繁體中文意思
     - "example_from_text": 直接從 \`content_fr\` 摘錄的完整原句
     - "explanation_zh": 給台灣初學者的簡明實用解析`;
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
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You are an expert French teacher for Taiwanese beginners (A1-A2). Return strict valid JSON only.',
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

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesSentence(sentence, item) {
  const forms = new Set(
    [...(Array.isArray(item.surface_forms) ? item.surface_forms : []), item.word]
      .map((s) => String(s || '').trim())
      .filter(Boolean)
  );
  for (const f of forms) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(f)}(?![\\p{L}\\p{N}])`, 'iu');
    if (re.test(sentence)) return true;
  }
  return false;
}

function validateGeneratedArticle(note, topicInfo, targetDate) {
  const errors = [];
  if (!note || typeof note !== 'object') {
    return ['Output is not an object'];
  }
  if (typeof note.title_fr !== 'string' || !note.title_fr.trim()) {
    errors.push('title_fr is required');
  }
  if (typeof note.title_zh !== 'string' || !note.title_zh.trim()) {
    errors.push('title_zh is required');
  }
  if (typeof note.content_fr !== 'string' || !note.content_fr.trim()) {
    errors.push('content_fr is required');
  } else {
    const wc = countFrenchWords(note.content_fr);
    if (wc < 85 || wc > 200) {
      errors.push(`content_fr word count (${wc}) must be between 85 and 200`);
    }
  }
  if (typeof note.content_zh !== 'string' || note.content_zh.trim().length < 30) {
    errors.push('content_zh must be a fluent Traditional Chinese translation');
  }

  if (!Array.isArray(note.vocabulary) || note.vocabulary.length < 8 || note.vocabulary.length > 10) {
    errors.push(`vocabulary must contain 8-10 items (got ${note.vocabulary?.length ?? 0})`);
  } else {
    note.vocabulary.forEach((v, idx) => {
      if (
        !v ||
        !v.word ||
        !v.pos ||
        !v.meaning_zh ||
        !v.context_sentence ||
        !v.context_sentence_zh
      ) {
        errors.push(`vocabulary[${idx}] missing required fields`);
      } else {
        if (v.gender !== 'm' && v.gender !== 'f' && v.gender !== 'none') {
          errors.push(`vocabulary[${idx}] invalid gender "${v.gender}"`);
        }
        if (!matchesSentence(v.context_sentence, v)) {
          errors.push(
            `vocabulary[${idx}] word/surface_forms ("${v.word}") not found in context_sentence`
          );
        }
      }
    });
  }

  if (!Array.isArray(note.grammar) || note.grammar.length < 2 || note.grammar.length > 4) {
    errors.push(`grammar must contain 2-4 items (got ${note.grammar?.length ?? 0})`);
  } else {
    note.grammar.forEach((g, idx) => {
      if (!g || !g.pattern || !g.structure || !g.meaning_zh || !g.example_from_text || !g.explanation_zh) {
        errors.push(`grammar[${idx}] missing required fields`);
      }
    });
  }

  if (errors.length === 0) {
    note.date = targetDate;
    note.topic = topicInfo.topic;
    note.topic_fr = topicInfo.topic_fr;
    note.cefr_level = note.cefr_level || 'A1–A2';
    note.word_count = countFrenchWords(note.content_fr);
    note.vocabulary = note.vocabulary.map((v) => ({
      ...v,
      article: v.article ? String(v.article).trim() : undefined,
      phonetic: v.phonetic ? String(v.phonetic).trim() : undefined,
      surface_forms: Array.isArray(v.surface_forms) && v.surface_forms.length > 0
        ? v.surface_forms.map((s) => String(s).trim()).filter(Boolean)
        : [String(v.word).trim()],
    }));
  }
  return errors;
}

async function generateStructuredArticle(topicInfo, targetDate, history) {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAi = Boolean(process.env.OPENAI_API_KEY?.trim());
  if (!hasGemini && !hasOpenAi) {
    throw new Error(
      'Missing LLM API key. Set GEMINI_API_KEY (recommended) or OPENAI_API_KEY before running without --dry-run.'
    );
  }

  let prompt = buildLlmPrompt(topicInfo, targetDate, history);
  let lastErrors = [];

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const rawNote = hasGemini ? await callGeminiJson(prompt) : await callOpenAiJson(prompt);
    const errors = validateGeneratedArticle(rawNote, topicInfo, targetDate);
    if (errors.length === 0) {
      return rawNote;
    }
    lastErrors = errors;
    console.warn(`[warn] LLM attempt ${attempt} validation failed: ${errors.join('; ')}`);
    prompt += `\n\n【修正指示】前一次輸出有以下問題，請務必修正後重新輸出完整 JSON：${errors.join('；')}`;
  }

  throw new Error(`LLM output failed validation after 2 attempts: ${lastErrors.join('; ')}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  await fs.mkdir(ARTICLES_DIR, { recursive: true });

  const targetFilePath = path.join(ARTICLES_DIR, `${opts.date}.json`);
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
    topics: [],
    records: [],
  });

  const topicInfo = pickTopic(history, opts.topic);
  console.log(
    `[topic] Date=${opts.date} | Topic="${topicInfo.topic}" (${topicInfo.topic_fr}) | Angle="${topicInfo.angle}"`
  );

  if (opts.dryRun) {
    const usedTopics = new Set((history.records || []).map((r) => r.topic));
    const remainingCount = TOPIC_POOL.filter((t) => !usedTopics.has(t.topic)).length;
    console.log(
      `[dry-run] History records=${(history.records || []).length} | Unused topics in pool=${remainingCount}/${TOPIC_POOL.length}`
    );
    console.log('[dry-run] Prompt preview prepared successfully (no API call made).');
    return;
  }

  console.log('[llm] Generating A1-A2 French topic article & extracted vocabulary...');
  const generated = await generateStructuredArticle(topicInfo, opts.date, history);

  await fs.writeFile(targetFilePath, JSON.stringify(generated, null, 2) + '\n', 'utf8');

  const timestamp = getTaipeiIsoTimestamp();
  const currentIndex = await readJsonOrDefault(INDEX_PATH, { updatedAt: timestamp, articles: [] });
  const existingArticles = Array.isArray(currentIndex.articles) ? currentIndex.articles : [];
  const filteredArticles = existingArticles.filter((a) => a.date !== opts.date);
  filteredArticles.unshift({
    date: opts.date,
    topic: generated.topic,
    topic_fr: generated.topic_fr,
    title_fr: generated.title_fr,
    title_zh: generated.title_zh,
    cefr_level: generated.cefr_level || 'A1–A2',
    word_count: generated.word_count,
    vocab_count: generated.vocabulary.length,
    file: `${opts.date}.json`,
  });
  filteredArticles.sort((a, b) => b.date.localeCompare(a.date));

  await fs.writeFile(
    INDEX_PATH,
    JSON.stringify({ updatedAt: timestamp, articles: filteredArticles }, null, 2) + '\n',
    'utf8'
  );

  const nextRecords = [
    ...(history.records || []).filter((r) => r.date !== opts.date),
    {
      date: opts.date,
      topic: generated.topic,
      topic_fr: generated.topic_fr,
      title_fr: generated.title_fr,
      words: generated.vocabulary.map((v) => v.word),
    },
  ].sort((a, b) => b.date.localeCompare(a.date));

  const nextTopics = Array.from(new Set([...(history.topics || []), generated.topic]));

  await fs.writeFile(
    HISTORY_PATH,
    JSON.stringify({ updatedAt: timestamp, topics: nextTopics, records: nextRecords }, null, 2) + '\n',
    'utf8'
  );

  console.log(
    `[done] Wrote ${targetFilePath} (words=${generated.word_count}, vocab=${generated.vocabulary.length}, grammar=${generated.grammar.length}) and updated index.json & history.json.`
  );
}

main().catch((err) => {
  console.error('[error]', err instanceof Error ? err.message : err);
  process.exit(1);
});
