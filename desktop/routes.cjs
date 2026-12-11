// IW-027: only serve packaged application resources.
'use strict';
const path = require('node:path');
const SCHEME = 'imperia:';
const HOST = 'app';
const APP_URL = 'imperia://app/index.html';
const allowed = new Set(['.html','.js','.css','.json','.png','.jpg','.jpeg','.webp','.gif','.svg','.ico','.mp3','.wav','.ogg','.webm','.woff','.woff2','.ttf','.otf','.txt']);
function resolveResource(raw, root) {
  let u, relative;
  try {
    u = new URL(raw);
    if (u.protocol !== SCHEME || u.hostname !== HOST || u.port || u.username || u.password) return null;
    relative = decodeURIComponent(u.pathname).replace(/^\//, '') || 'index.html';
  } catch { return null; }
  if (/[\\:\x00-\x1f]/.test(relative)) return null;
  const parts = relative.split('/');
  if (parts.some(p => !p || p === '.' || p === '..' || p.startsWith('.') || /[. ]$/.test(p))) return null;
  if (relative !== 'index.html' && !(parts.length > 1 && ['js','assets'].includes(parts[0]))) return null;
  if (!allowed.has(path.extname(relative).toLowerCase())) return null;
  const full = path.resolve(root, ...parts);
  const rel = path.relative(root, full);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? full : null;
}
function isAppPage(raw) { try { const u=new URL(raw); return u.protocol===SCHEME && u.hostname===HOST && !u.port && !u.username && !u.password && ['/', '/index.html'].includes(u.pathname); } catch { return false; } }
function isExternalLink(raw) { try { const u=new URL(raw); return u.protocol==='https:' && !u.username && !u.password; } catch { return false; } }
module.exports={APP_URL,resolveResource,isAppPage,isExternalLink};
