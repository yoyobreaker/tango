import { getDatabase } from '@netlify/database';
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

interface SyncRow {
  state_json: unknown;
  revision: number;
  updated_at: string;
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

  const db = getDatabase();

  if (req.method === 'GET') {
    try {
      const rows = await db.sql<SyncRow>`
        SELECT state_json, revision, updated_at
        FROM user_sync_state
        WHERE user_id = ${user.id}
        LIMIT 1
      `;
      const row = rows[0];
      if (!row) {
        return jsonResponse({
          exists: false,
          state: null,
          revision: 0,
          updatedAt: null,
        });
      }
      return jsonResponse({
        exists: true,
        state: row.state_json,
        revision: Number(row.revision) || 1,
        updatedAt: row.updated_at,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Database read failed';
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
      await db.sql`
        DELETE FROM user_sync_state
        WHERE user_id = ${user.id}
      `;
      return jsonResponse({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Database delete failed';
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
      const existingRows = await db.sql<SyncRow>`
        SELECT state_json, revision, updated_at
        FROM user_sync_state
        WHERE user_id = ${user.id}
        LIMIT 1
      `;
      const existing = existingRows[0];

      if (
        existing &&
        !force &&
        baseRevision !== null &&
        Number(existing.revision) > baseRevision
      ) {
        return jsonResponse(
          {
            conflict: true,
            state: existing.state_json,
            revision: Number(existing.revision),
            updatedAt: existing.updated_at,
          },
          409
        );
      }

      const serialized = JSON.stringify(sanitizedState);
      const savedRows = await db.sql<{ revision: number; updated_at: string }>`
        INSERT INTO user_sync_state (user_id, email, state_json, revision, updated_at)
        VALUES (${user.id}, ${user.email ?? null}, ${serialized}::jsonb, 1, NOW())
        ON CONFLICT (user_id) DO UPDATE
        SET
          email = EXCLUDED.email,
          state_json = EXCLUDED.state_json,
          revision = user_sync_state.revision + 1,
          updated_at = NOW()
        RETURNING revision, updated_at
      `;
      const saved = savedRows[0];
      return jsonResponse({
        ok: true,
        revision: Number(saved?.revision) || 1,
        updatedAt: saved?.updated_at ?? new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Database write failed';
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
