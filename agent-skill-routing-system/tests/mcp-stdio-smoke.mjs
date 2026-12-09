import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const bridgePath = path.join(repoRoot, 'skill-router-mcp.js');

function startMockRouter() {
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'healthy' }));
      return;
    }

    if (req.method === 'GET' && req.url === '/skills') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify([
        { name: 'mcp-client-integration', category: 'coding', description: 'Integrates MCP clients' },
      ]));
      return;
    }

    if (req.method === 'POST' && req.url === '/route') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        let task = '';
        try {
          task = JSON.parse(body).task || '';
        } catch {
          task = '';
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          task,
          selectedSkills: [
            { name: 'mcp-client-integration', score: 0.99, description: 'Integrates MCP clients' },
          ],
          attributionFooter: '> 📖 skill(local cache): mcp-client-integration',
        }));
      });
      return;
    }

    if (req.method === 'GET' && req.url === '/skill/mcp-client-integration') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(`---\nname: mcp-client-integration\nmetadata:\n  domain: coding\n---\n# MCP Client Integration\nFollow the MCP workflow.`);
      return;
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
  });

  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Failed to bind mock router'));
        return;
      }
      resolve({ server, port: address.port });
    });
    server.on('error', reject);
  });
}

function waitForLine(rl, predicate, timeoutMs, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      rl.off('line', onLine);
      reject(new Error(`Timeout waiting for ${label}`));
    }, timeoutMs);

    function onLine(line) {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (predicate(msg)) {
        clearTimeout(timer);
        rl.off('line', onLine);
        resolve(msg);
      }
    }

    rl.on('line', onLine);
  });
}

async function main() {
  const { server, port } = await startMockRouter();
  const child = spawn(process.execPath, [bridgePath], {
    cwd: repoRoot,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      SKILL_ROUTER_URL: `http://127.0.0.1:${port}`,
      SKILL_ROUTER_SYNC_API_DOC: 'false',
      SKILL_ROUTER_LOG_FILE: '/tmp/skill-router-mcp-test.log',
    },
  });

  const rl = createInterface({ input: child.stdout });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

  try {
    const send = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`);

    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'smoke-test', version: '1.0.0' } } });
    const init = await waitForLine(rl, (m) => m.id === 1, 5000, 'initialize response');
    assert.equal(init.jsonrpc, '2.0');
    assert.equal(init.result.serverInfo.name, 'skill-router-mcp');

    send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    const toolsList = await waitForLine(rl, (m) => m.id === 2, 5000, 'tools/list response');
    const toolNames = toolsList.result.tools.map((t) => t.name);
    assert(toolNames.includes('route_to_skill'));
    assert(toolNames.includes('list_skills'));

    send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_skills', arguments: {} } });
    const listCall = await waitForLine(rl, (m) => m.id === 3, 5000, 'list_skills response');
    assert(!listCall.error);
    assert.match(listCall.result.content[0].text, /mcp-client-integration/);

    send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'route_to_skill', arguments: { task: 'Integrate an MCP client' } } });
    const routeCall = await waitForLine(rl, (m) => m.id === 4, 5000, 'route_to_skill response');
    assert(!routeCall.error);
    const text = routeCall.result.content[0].text;
    assert.match(text, /# mcp-client-integration/);
    assert.match(text, /Follow the MCP workflow\./);
    assert.match(text, /skill\(local cache\): mcp-client-integration/);

    console.log('MCP stdio smoke test passed');
  } catch (err) {
    console.error('MCP stdio smoke test failed');
    console.error(err.stack || err.message);
    console.error('--- bridge stderr ---');
    console.error(stderr);
    process.exitCode = 1;
  } finally {
    rl.close();
    child.kill('SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise((resolve) => setTimeout(resolve, 1000))]);
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err.stack || err.message);
  process.exit(1);
});
