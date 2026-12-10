import type { Config } from '@netlify/functions';

const DEFAULT_REPO = 'yoyobreaker/tango';
const DEFAULT_REF = 'main';
const DEFAULT_WORKFLOWS = 'daily-asahi-news.yml,daily-french-article.yml';

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const WORKFLOW_RE = /^[A-Za-z0-9_.-]+\.ya?ml$/;

async function dispatchWorkflow(
  repo: string,
  ref: string,
  workflow: string,
  token: string
): Promise<{ workflow: string; ok: boolean; status: number; detail: string }> {
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(
    workflow
  )}/dispatches`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'Trilingo-Netlify-Scheduler',
    },
    body: JSON.stringify({ ref }),
    signal: AbortSignal.timeout(10_000),
  });

  if (res.status === 204 || res.ok) {
    return {
      workflow,
      ok: true,
      status: res.status,
      detail: `HTTP ${res.status}`,
    };
  }

  const body = (await res.text().catch(() => '')).slice(0, 300);
  return {
    workflow,
    ok: false,
    status: res.status,
    detail: `HTTP ${res.status}${body ? `: ${body}` : ''}`,
  };
}

export default async (req: Request): Promise<void> => {
  const payload = (await req.json().catch(() => ({}))) as { next_run?: unknown };
  const nextRun = typeof payload.next_run === 'string' ? payload.next_run : 'unknown';
  console.log(
    `[scheduler] Invoked at ${new Date().toISOString()} (next_run=${nextRun})`
  );

  const token = (Netlify.env.get('GITHUB_DISPATCH_TOKEN') || '').trim();
  if (!token) {
    const msg =
      'Missing GITHUB_DISPATCH_TOKEN env var (requires GitHub PAT with Actions write permission).';
    console.error(`[scheduler] ${msg}`);
    throw new Error(msg);
  }

  const repo = (Netlify.env.get('GITHUB_REPO') || DEFAULT_REPO).trim();
  if (!REPO_RE.test(repo)) {
    throw new Error(`Invalid GITHUB_REPO value: ${repo}`);
  }

  const ref = (Netlify.env.get('GITHUB_REF') || DEFAULT_REF).trim();
  if (!ref) {
    throw new Error('GITHUB_REF must not be empty.');
  }

  const workflowsRaw = (
    Netlify.env.get('GITHUB_DAILY_WORKFLOWS') || DEFAULT_WORKFLOWS
  ).trim();
  const workflows = workflowsRaw
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);

  if (workflows.length === 0) {
    throw new Error('GITHUB_DAILY_WORKFLOWS must specify at least one workflow file.');
  }
  for (const wf of workflows) {
    if (!WORKFLOW_RE.test(wf)) {
      throw new Error(`Invalid workflow filename in GITHUB_DAILY_WORKFLOWS: ${wf}`);
    }
  }

  const failures: string[] = [];
  for (const workflow of workflows) {
    try {
      const result = await dispatchWorkflow(repo, ref, workflow, token);
      if (result.ok) {
        console.log(`[scheduler] Dispatched ${repo}/${workflow}@${ref} (${result.detail})`);
      } else {
        console.error(
          `[scheduler] Failed to dispatch ${repo}/${workflow}@${ref}: ${result.detail}`
        );
        failures.push(`${workflow} (${result.detail})`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[scheduler] Error dispatching ${repo}/${workflow}@${ref}: ${msg}`);
      failures.push(`${workflow} (${msg})`);
    }
  }

  if (failures.length > 0) {
    throw new Error(`Failed to dispatch workflow(s): ${failures.join('; ')}`);
  }
};

export const config: Config = {
  // 23:55 UTC == 07:55 Asia/Taipei (UTC+8, no DST)
  schedule: '55 23 * * *',
};
