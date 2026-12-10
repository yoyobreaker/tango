import { getStore } from '@netlify/blobs';
import type { Config, Context } from '@netlify/functions';
import { getUser, verifyRequestOrigin } from '@netlify/identity';

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_CARDS = 5000;

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, private',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: SECURITY_HEADERS });
}

interface SyncBlobRecord {
  state: Record<string, unknown>;
  revision: number;
  updatedAt: string;
}

function sanitizeIncomingState(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version !== 'number') return null;
  if (!Array.isArray(obj.cards) || obj.cards.length > MAX_CARDS) return null;
  if (!obj.settings || typeof obj.settings !== 'object') return null;

  return {
    version: obj.version,
    cards: obj.cards,
    settings: obj.settings,
    dailyLogs: obj.dailyLogs && typeof obj.dailyLogs === 'object' ? obj.dailyLogs : {},
    dailyDrop:
      obj.dailyDrop && typeof obj.dailyDrop === 'object'
        ? obj.dailyDrop
        : { lastDropDate: null, deliveredIds: [] },
    wordBankPool: [],
    wordBankSyncedAt: null,
    recentOutcomes:
      obj.recentOutcomes && typeof obj.recentOutcomes === 'object'
        ? obj.recentOutcomes
        : { en: [], ja: [], fr: [] },
    newsReviews:
      obj.newsReviews && typeof obj.newsReviews === 'object' ? obj.newsReviews : {},
    frenchArticleReviews:
      obj.frenchArticleReviews && typeof obj.frenchArticleReviews === 'object'
        ? obj.frenchArticleReviews
        : {},
  };
}

export default async (req: Request, _context: Context): Promise<Response> => {
  let user;
  try {
    user = await getUser();
  } catch {
    return jsonResponse({ error: '身份驗證失敗，請重新登入' }, 401);
  }

  if (!user || !user.id) {
    return jsonResponse({ error: '請先登入帳號再同步學習紀錄' }, 401);
  }

  const deployContext = Netlify.env.get('CONTEXT') || 'production';
  const storeName =
    deployContext === 'production' ? 'trilingo-sync-prod' : 'trilingo-sync-preview';
  const store = getStore({ name: storeName, consistency: 'strong' });
  const blobKey = `users/${user.id}`;

  if (req.method === 'GET') {
    try {
      const existing = await store.getWithMetadata(blobKey, {
        type: 'json',
        consistency: 'strong',
      });
      if (!existing || !existing.data) {
        return jsonResponse({
          exists: false,
          state: null,
          revision: 0,
          updatedAt: null,
        });
      }
      const record = existing.data as SyncBlobRecord;
      return jsonResponse({
        exists: true,
        state: record.state,
        revision: Number(record.revision) || 1,
        updatedAt: record.updatedAt ?? null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blob read failed';
      return jsonResponse({ error: `讀取雲端紀錄失敗：${msg}` }, 500);
    }
  }

  // State-changing requests require strict same-origin CSRF verification + custom header
  try {
    verifyRequestOrigin(req);
  } catch {
    return jsonResponse({ error: '來源驗證未通過（CSRF Protection）' }, 403);
  }

  if (req.headers.get('x-requested-with') !== 'TrilingoSync') {
    return jsonResponse({ error: '缺少同步驗證標頭' }, 403);
  }

  if (req.method === 'DELETE') {
    try {
      await store.delete(blobKey);
      return jsonResponse({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blob delete failed';
      return jsonResponse({ error: `清除雲端紀錄失敗：${msg}` }, 500);
    }
  }

  if (req.method === 'PUT') {
    const contentLength = Number(req.headers.get('content-length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return jsonResponse({ error: '同步資料過大（上限 2 MB）' }, 413);
    }

    let rawBody: string;
    try {
      rawBody = await req.text();
    } catch {
      return jsonResponse({ error: '無法讀取請求內容' }, 400);
    }

    if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
      return jsonResponse({ error: '同步資料過大（上限 2 MB）' }, 413);
    }

    let payload: { state?: unknown; baseRevision?: unknown; force?: unknown };
    try {
      payload = JSON.parse(rawBody) as {
        state?: unknown;
        baseRevision?: unknown;
        force?: unknown;
      };
    } catch {
      return jsonResponse({ error: 'JSON 格式無效' }, 400);
    }

    const sanitizedState = sanitizeIncomingState(payload.state);
    if (!sanitizedState) {
      return jsonResponse({ error: '學習紀錄結構驗證失敗或單字數超出上限' }, 400);
    }

    const baseRevision =
      typeof payload.baseRevision === 'number' ? payload.baseRevision : null;
    const force = payload.force === true;

    try {
      const existing = await store.getWithMetadata(blobKey, {
        type: 'json',
        consistency: 'strong',
      });
      const existingRecord = (existing?.data as SyncBlobRecord | null) ?? null;
      const existingRevision = existingRecord ? Number(existingRecord.revision) || 1 : 0;

      if (existingRecord && !force && baseRevision !== null && existingRevision > baseRevision) {
        return jsonResponse(
          {
            conflict: true,
            state: existingRecord.state,
            revision: existingRevision,
            updatedAt: existingRecord.updatedAt,
          },
          409
        );
      }

      const nextRevision = existingRevision + 1;
      const updatedAt = new Date().toISOString();
      const recordToSave: SyncBlobRecord = {
        state: sanitizedState,
        revision: nextRevision,
        updatedAt,
      };
      const writeResult = force
        ? await store.setJSON(blobKey, recordToSave)
        : await store.setJSON(
            blobKey,
            recordToSave,
            existing?.etag ? { onlyIfMatch: existing.etag } : { onlyIfNew: true }
          );

      if (!force && !writeResult.modified) {
        const latest = (await store.get(blobKey, {
          type: 'json',
          consistency: 'strong',
        })) as SyncBlobRecord | null;
        return jsonResponse(
          {
            conflict: true,
            state: latest?.state ?? null,
            revision: Number(latest?.revision) || nextRevision,
            updatedAt: latest?.updatedAt ?? null,
          },
          409
        );
      }

      return jsonResponse({
        ok: true,
        revision: nextRevision,
        updatedAt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blob write failed';
      return jsonResponse({ error: `寫入雲端紀錄失敗：${msg}` }, 500);
    }
  }

  return jsonResponse({ error: '不支援的請求方法' }, 405);
};

export const config: Config = {
  path: '/api/sync',
  method: ['GET', 'PUT', 'DELETE'],
  rateLimit: {
    action: 'rate_limit',
    aggregateBy: 'ip',
    windowSize: 60,
    windowLimit: 60,
  },
};
