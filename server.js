// server.js - Native Node.js Static Server (Zero external dependencies)
const http = require('http');
const fs = require('fs');
const path = require('path');

const DEFAULT_PORT = parseInt(process.env.PORT, 10) || 5173;
const BASE_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',
  '.tex': 'text/plain; charset=utf-8'
};

function sendErrorPage(res, status, title, detail, headOnly) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(headOnly ? undefined : `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${status} ${title}</title></head>
<body style="font-family: sans-serif; padding: 40px; text-align: center;">
  <h2>${status} - ${title}</h2>
  <p>${detail}</p>
  <a href="/" style="color: #047857; text-decoration: none; font-weight: bold;">&larr; Return to CivicTrack Home</a>
</body>
</html>`);
}

/**
 * Map a request URL to a file inside BASE_DIR.
 * Returns null for anything that must not be served: malformed escapes, null
 * bytes, paths outside the site and dotfiles such as .git.
 */
function resolveRequestPath(reqUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(reqUrl.split(/[?#]/)[0]);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  if (pathname.endsWith('/')) pathname += 'index.html';

  const filePath = path.join(BASE_DIR, pathname);
  const relative = path.relative(BASE_DIR, filePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  if (relative.split(path.sep).some(part => part.startsWith('.'))) return null;
  return filePath;
}

function findFile(filePath, callback) {
  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) return callback(filePath, stats);
    // Same behaviour as "cleanUrls" on Vercel: /synopsis serves synopsis.html
    if (path.extname(filePath)) return callback(null);
    const htmlPath = `${filePath}.html`;
    fs.stat(htmlPath, (htmlErr, htmlStats) => {
      if (!htmlErr && htmlStats.isFile()) callback(htmlPath, htmlStats);
      else callback(null);
    });
  });
}

function handleRequest(req, res) {
  const headOnly = req.method === 'HEAD';
  if (req.method !== 'GET' && !headOnly) {
    res.setHeader('Allow', 'GET, HEAD');
    sendErrorPage(res, 405, 'Method Not Allowed', 'This server only serves static files.');
    return;
  }

  const requested = resolveRequestPath(req.url);
  if (!requested) {
    sendErrorPage(res, 404, 'Page Not Found', 'The requested file could not be located.', headOnly);
    return;
  }

  findFile(requested, (filePath, stats) => {
    if (!filePath) {
      sendErrorPage(res, 404, 'Page Not Found', 'The requested file could not be located.', headOnly);
      return;
    }

    const headers = {
      'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stats.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    if (headOnly) {
      res.writeHead(200, headers);
      res.end();
      return;
    }

    const readStream = fs.createReadStream(filePath);
    readStream.on('open', () => {
      res.writeHead(200, headers);
      readStream.pipe(res);
    });
    readStream.on('error', (err) => {
      console.error('Read error:', err.message);
      if (res.headersSent) res.destroy();
      else sendErrorPage(res, 500, 'Server Error', 'The file could not be read.');
    });
    res.on('close', () => readStream.destroy());
  });
}

function createServerOnPort(port) {
  const server = http.createServer(handleRequest);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} is in use, trying port ${port + 1}...`);
      createServerOnPort(port + 1);
    } else {
      console.error('Server error:', err);
      process.exitCode = 1;
    }
  });

  server.listen(port, () => {
    console.log(`====================================================`);
    console.log(` CivicTrack - Student Attendance for Community Projects`);
    console.log(` Web Server running at: http://localhost:${port}`);
    console.log(` Serving directory: ${BASE_DIR}`);
    console.log(`====================================================`);
  });
}

if (require.main === module) createServerOnPort(DEFAULT_PORT);

module.exports = { handleRequest, resolveRequestPath };
