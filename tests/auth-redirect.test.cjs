const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const repo = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(repo, 'js', 'auth.js'), 'utf8');

function loadRedirectHelper(location) {
  const context = {
    window: { location },
    document: {
      getElementById() { return null; },
      querySelector() { return null; }
    },
    localStorage: { getItem() { return null; } },
    console,
    Set,
    URLSearchParams
  };
  vm.runInNewContext(`${source}\nthis.getAuthRedirectTo = getAuthRedirectTo;`, context);
  return context.getAuthRedirectTo();
}

test('Google OAuth keeps link parameters but removes the obsolete media auto-open flag', () => {
  assert.equal(loadRedirectHelper({
    protocol: 'https:',
    hostname: 'www.classkru.com',
    origin: 'https://www.classkru.com',
    search: '?media_test=1&line_link=success'
  }), 'https://www.classkru.com/index.html?line_link=success');
});

test('the apex domain is normalized to the public www domain', () => {
  assert.equal(loadRedirectHelper({
    protocol: 'https:',
    hostname: 'classkru.com',
    origin: 'https://classkru.com',
    search: ''
  }), 'https://www.classkru.com/index.html');
});

test('local development keeps its own origin and callback path', () => {
  assert.equal(loadRedirectHelper({
    protocol: 'http:',
    hostname: 'localhost',
    origin: 'http://localhost:8000',
    search: ''
  }), 'http://localhost:8000/index.html');
});

test('the landing page forwards OAuth responses and routes without media auto-open', () => {
  const home = fs.readFileSync(path.join(repo, 'home.html'), 'utf8');
  assert.match(home, /access_token/);
  assert.match(home, /forwardedParams\.delete\('media_test'\)/);
  assert.match(home, /location\.replace\(`index\.html\$\{query \? `\?\$\{query\}` : ''\}\$\{location\.hash\}`\)/);
  assert.doesNotMatch(source, /get\('media_test'\)[\s\S]{0,250}openInteractiveMediaStudio/);

  const script = home.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'landing page redirect script exists');
  let redirectedTo = '';
  vm.runInNewContext(script, {
    location: {
      search: '?code=oauth-response&media_test=1',
      hash: '#library',
      replace(url) { redirectedTo = url; }
    },
    URLSearchParams,
    decodeURIComponent
  });
  assert.equal(redirectedTo, 'index.html?code=oauth-response#library');
});
