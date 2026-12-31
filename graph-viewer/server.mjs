import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env.omni');
const INDEX_PATH = path.join(__dirname, 'index.html');

const OMNIGRAPH_URL = (process.env.OMNIGRAPH_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
const GRAPH_ID = process.env.OMNIGRAPH_GRAPH || 'beads';
const ACTOR = process.env.OMNIGRAPH_ACTOR || 'frontend';
const PORT = Number(process.env.PORT || 4173);
const HOST = '127.0.0.1';

function loadBearerToken() {
  if (process.env.OMNIGRAPH_TOKEN) {
    return process.env.OMNIGRAPH_TOKEN.trim();
  }
  const raw = fs.readFileSync(ENV_PATH, 'utf8').trim();
  const prefix = 'OMNIGRAPH_SERVER_BEARER_TOKENS_JSON=';
  const line = raw.split(/\r?\n/).find((l) => l.startsWith(prefix));
  if (!line) {
    throw new Error(`Missing ${prefix} in ${ENV_PATH}`);
  }
  const tokens = JSON.parse(line.slice(prefix.length));
  const token = tokens[ACTOR] || tokens['human-ashwin'] || Object.values(tokens)[0];
  if (!token) {
    throw new Error(`No bearer token found for actor "${ACTOR}" in ${ENV_PATH}`);
  }
  return token;
}

const BEARER_TOKEN = loadBearerToken();

function apiHeaders() {
  return {
    Authorization: `Bearer ${BEARER_TOKEN}`,
    'Omnigraph-Http-Api': '0.14',
    'Content-Type': 'application/json',
  };
}

async function omniGet(subpath) {
  const url = `${OMNIGRAPH_URL}/graphs/${encodeURIComponent(GRAPH_ID)}${subpath}`;
  const res = await fetch(url, { method: 'GET', headers: apiHeaders() });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GET ${subpath} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return JSON.parse(text);
}

async function omniQuery(branch, query) {
  const url = `${OMNIGRAPH_URL}/graphs/${encodeURIComponent(GRAPH_ID)}/query`;
  const res = await fetch(url, {
    method: 'POST',
    headers: apiHeaders(),
    body: JSON.stringify({ branch, query }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`QUERY failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return JSON.parse(text);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function handleGraphData(branch) {
  const [
    agentsRes,
    issuesRes,
    notesRes,
    blocksRes,
    subtaskRes,
    discRes,
    claimedRes,
    aboutRes,
    authoredRes,
    commitsRes,
  ] = await Promise.all([
    omniQuery(
      branch,
      'query v_agents() { match { $a: Agent } return { $a.slug, $a.name, $a.role } order { $a.role asc, $a.slug asc } limit 200 }'
    ),
    omniQuery(
      branch,
      'query v_issues() { match { $i: Issue } return { $i.slug, $i.title, $i.description, $i.kind, $i.status, $i.priority, $i.labels, $i.created_at, $i.updated_at } order { $i.priority asc, $i.slug asc } limit 200 }'
    ),
    omniQuery(
      branch,
      'query v_notes() { match { $n: Note } return { $n.slug, $n.kind, $n.body, $n.created_at } order { $n.created_at asc } limit 200 }'
    ),
    omniQuery(
      branch,
      'query v_blocks() { match { $s: Issue  $d: Issue  $s $e:blocks $d } return { $s.slug as src, $d.slug as dst, $e.reason as reason } limit 500 }'
    ),
    omniQuery(
      branch,
      'query v_subtask() { match { $s: Issue  $d: Issue  $s subtaskOf $d } return { $s.slug as src, $d.slug as dst } limit 500 }'
    ),
    omniQuery(
      branch,
      'query v_disc() { match { $s: Issue  $d: Issue  $s discoveredFrom $d } return { $s.slug as src, $d.slug as dst } limit 500 }'
    ),
    omniQuery(
      branch,
      'query v_claimed() { match { $s: Issue  $d: Agent  $s $e:claimedBy $d } return { $s.slug as src, $d.slug as dst, $e.claimed_at as claimed_at } limit 500 }'
    ),
    omniQuery(
      branch,
      'query v_about() { match { $s: Note  $d: Issue  $s about $d } return { $s.slug as src, $d.slug as dst } limit 500 }'
    ),
    omniQuery(
      branch,
      'query v_authored() { match { $s: Note  $d: Agent  $s authoredBy $d } return { $s.slug as src, $d.slug as dst } limit 500 }'
    ),
    omniGet(`/commits?branch=${encodeURIComponent(branch)}&limit=40`).catch(() => ({ commits: [] })),
  ]);

  const nodes = [];
  for (const r of agentsRes.rows || []) {
    nodes.push({
      id: r['a.slug'],
      type: 'Agent',
      label: r['a.slug'],
      name: r['a.name'] || r['a.slug'],
      role: r['a.role'] || '',
      props: r,
    });
  }
  for (const r of issuesRes.rows || []) {
    nodes.push({
      id: r['i.slug'],
      type: 'Issue',
      label: r['i.slug'],
      title: r['i.title'] || r['i.slug'],
      kind: r['i.kind'] || 'task',
      status: r['i.status'] || 'open',
      priority: r['i.priority'] ?? 2,
      labels: r['i.labels'] || [],
      description: r['i.description'] || '',
      created_at: r['i.created_at'] || '',
      updated_at: r['i.updated_at'] || '',
      props: r,
    });
  }
  for (const r of notesRes.rows || []) {
    nodes.push({
      id: r['n.slug'],
      type: 'Note',
      label: r['n.slug'],
      kind: r['n.kind'] || 'context',
      body: r['n.body'] || '',
      created_at: r['n.created_at'] || '',
      props: r,
    });
  }

  const edges = [];
  const pushEdges = (rows, type) => {
    for (const r of rows || []) {
      edges.push({
        src: r.src,
        dst: r.dst,
        type,
        meta: r.reason || r.claimed_at || '',
      });
    }
  };
  pushEdges(blocksRes.rows, 'Blocks');
  pushEdges(subtaskRes.rows, 'SubtaskOf');
  pushEdges(discRes.rows, 'DiscoveredFrom');
  pushEdges(claimedRes.rows, 'ClaimedBy');
  pushEdges(aboutRes.rows, 'About');
  pushEdges(authoredRes.rows, 'AuthoredBy');

  return {
    branch,
    graph: GRAPH_ID,
    actor: ACTOR,
    graph_commit_id: issuesRes.graph_commit_id || agentsRes.graph_commit_id || null,
    fetched_at: new Date().toISOString(),
    nodes,
    edges,
    commits: commitsRes.commits || [],
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);

    if (req.method !== 'GET') {
      return sendJson(res, 405, { error: 'Read-only viewer: only GET is allowed.' });
    }

    if (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html') {
      const html = fs.readFileSync(INDEX_PATH, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      return res.end(html);
    }

    if (reqUrl.pathname === '/api/branches') {
      const data = await omniGet('/branches');
      return sendJson(res, 200, {
        graph: GRAPH_ID,
        actor: ACTOR,
        branches: data.branches || ['main'],
      });
    }

    if (reqUrl.pathname === '/api/graph') {
      const branch = reqUrl.searchParams.get('branch') || 'main';
      const data = await handleGraphData(branch);
      return sendJson(res, 200, data);
    }

    if (reqUrl.pathname === '/api/diff') {
      const source = reqUrl.searchParams.get('source') || '';
      const target = reqUrl.searchParams.get('target') || 'main';
      if (!source || source === target) {
        return sendJson(res, 200, { changes: [] });
      }
      const data = await omniGet(
        `/branches/diff?source=${encodeURIComponent(source)}&target=${encodeURIComponent(target)}`
      );
      return sendJson(res, 200, data);
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 502, {
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Omnigraph read-only browser running at http://${HOST}:${PORT}`);
  console.log(`Proxying graph "${GRAPH_ID}" on ${OMNIGRAPH_URL} as actor "${ACTOR}"`);
});
