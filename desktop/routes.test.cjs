const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {resolveResource,isAppPage,isExternalLink}=require('./routes.cjs');
const root=path.resolve('fixture');
for(const [url,expected] of [
 ['imperia://app/','index.html'],['imperia://app/index.html','index.html'],['imperia://app/js/emblems.js?v=iw026a','js/emblems.js'],['imperia://app/assets/audio/Teletype%20Loop.mp3','assets/audio/Teletype Loop.mp3'],['imperia://app/assets/emblems/catalog.json','assets/emblems/catalog.json'],['imperia://app/assets/emblems/foo.png','assets/emblems/foo.png']])test('serves '+url,()=>assert.equal(resolveResource(url,root),path.resolve(root,expected)));
for(const url of ['https://app/index.html','imperia://other/index.html','imperia://app:123/index.html','imperia://user@app/index.html','imperia://app/package.json','imperia://app/desktop/main.cjs','imperia://app/js/../../package.json','imperia://app/assets/%2e%2e%2f%2e%2e%2fsecret.txt','imperia://app/assets/%5csecret.png','imperia://app/assets/C%3a/secret.png','imperia://app/assets/.hidden.png','imperia://app/assets/x.exe','imperia://app/assets/%00.png','imperia://app/assets/foo.png%20','imperia://app/assets/%ZZ.png'])test('rejects '+url,()=>assert.equal(resolveResource(url,root),null));
test('navigation allowlist',()=>{assert.ok(isAppPage('imperia://app/index.html'));assert.ok(!isAppPage('imperia://app/js/video.js'));assert.ok(!isAppPage('https://app/index.html'));assert.ok(isExternalLink('https://commons.wikimedia.org/wiki/File:Example.png'));assert.ok(!isExternalLink('file:///C:/Windows'));assert.ok(!isExternalLink('https://user@example.org'));});
