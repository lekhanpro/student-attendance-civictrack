const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { handleRequest } = require('../server.js');

let server;
before(() => new Promise(resolve => {
  server = http.createServer(handleRequest).listen(0, '127.0.0.1', resolve);
}));
after(() => {
  server.close();
  server.closeAllConnections();
});

// http.request is used instead of fetch because fetch normalises "/../" away.
function request(path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: server.address().port, path, method }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    // A crash in the handler leaves the request open, so fail instead of hanging
    req.setTimeout(5000, () => req.destroy(new Error(`no response for ${path}`)));
    req.on('error', reject);
    req.end();
  });
}

test('serves the app and its assets with the right types', async () => {
  const home = await request('/');
  assert.equal(home.status, 200);
  assert.match(home.headers['content-type'], /text\/html/);
  assert.match(home.body, /<title>CivicTrack/);
  assert.match((await request('/js/app.js?v=1')).headers['content-type'], /javascript/);
});

test('/synopsis works without the extension, as it does on Vercel', async () => {
  const res = await request('/synopsis');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/html/);
});

test('malformed URLs get a 404 and do not crash the process', async () => {
  for (const path of ['/%', '/%E0%A4%A', '/%00', '/index.html%00.png']) {
    assert.equal((await request(path)).status, 404, path);
  }
  assert.equal((await request('/')).status, 200);
});

test('dotfiles and paths outside the site are never served', async () => {
  for (const path of ['/.git/config', '/.gitignore', '/js/../.git/HEAD', '/%2egit/config',
    '/../../../../etc/passwd', '/..%2f..%2f..%2f..%2fetc%2fpasswd']) {
    assert.equal((await request(path)).status, 404, path);
  }
});

test('the 404 page does not echo the requested URL', async () => {
  const res = await request('/%3Cscript%3Ealert(1)%3C/script%3E');
  assert.equal(res.status, 404);
  assert.doesNotMatch(res.body, /alert/);
});

test('HEAD sends no body and other methods are rejected', async () => {
  const head = await request('/index.html', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.ok(Number(head.headers['content-length']) > 0);
  assert.equal((await request('/', 'POST')).status, 405);
});
