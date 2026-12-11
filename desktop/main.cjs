// ROTWORKS Software — IMPERIA WIRE / IW-027 desktop preview
'use strict';
const {app, BrowserWindow, protocol, net, session, shell, Menu, dialog} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {APP_URL,resolveResource,isAppPage,isExternalLink} = require('./routes.cjs');
protocol.registerSchemesAsPrivileged([{scheme:'imperia', privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
app.setName('IMPERIA WIRE');
const profile = path.join(app.getPath('appData'), 'ROTWORKS Software', 'IMPERIA WIRE');
fs.mkdirSync(profile,{recursive:true});
app.setPath('userData',profile);
if (process.platform==='win32') app.setAppUserModelId('com.rotworks.imperiawire');
let win;
function openExternal(url) { if(isExternalLink(url)) shell.openExternal(url).catch(e=>console.warn('External link failed:',e.message)); }
function installProtocol() {
  const root=app.getAppPath();
  protocol.handle('imperia', async request=>{
    if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed',{status:405});
    const file=resolveResource(request.url,root);
    if (!file) return new Response('Not found',{status:404});
    try {
      // A real-path check also rejects a development-tree symlink outside the app.
      const realRoot=await fs.promises.realpath(root);
      const realFile=await fs.promises.realpath(file);
      const rel=path.relative(realRoot,realFile);
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || !(await fs.promises.stat(realFile)).isFile()) return new Response('Not found',{status:404});
      return await net.fetch(pathToFileURL(realFile).href,{method:request.method,headers:request.headers});
    } catch (e) { console.warn('Local resource failed:',request.url,e.message); return new Response('Not found',{status:404}); }
  });
}
function configureSession(){
  const s=session.defaultSession;
  s.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
  s.setPermissionCheckHandler(()=>false);
  // Local web UI, not an embedded general-purpose browser.
  s.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_details,callback)=>callback({cancel:true}));
  s.on('will-download',(event,item,contents)=>{
    if (!win || contents!==win.webContents || !(/^(?:blob:imperia:\/\/app(?:\/|$)|data:(?:image\/png|text\/plain|application\/json|application\/octet-stream)[;,])/i.test(item.getURL()))) {event.preventDefault();return;}
    const name=path.basename(item.getFilename()).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_') || 'imperia-wire-export';
    item.setSaveDialogOptions({title:'Save IMPERIA WIRE export',defaultPath:path.join(app.getPath('downloads'),name)});
  });
}
function createWindow(){
  win=new BrowserWindow({title:'IMPERIA WIRE — ROTWORKS Software',width:1440,height:920,minWidth:720,minHeight:500,backgroundColor:'#101611',show:false,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false}});
  win.webContents.setWindowOpenHandler(({url})=>{openExternal(url);return {action:'deny'};});
  win.webContents.on('will-navigate',(event,url)=>{if(!isAppPage(url)){event.preventDefault();openExternal(url);}});
  win.webContents.on('will-redirect',(event,url)=>{if(!isAppPage(url))event.preventDefault();});
  win.webContents.on('will-attach-webview',event=>event.preventDefault());
  win.once('ready-to-show',()=>win?.show());
  win.on('closed',()=>{win=null;});
  win.loadURL(APP_URL).catch(e=>{dialog.showErrorBox('IMPERIA WIRE startup error',e.message);app.quit();});
}
if(!app.requestSingleInstanceLock()){app.quit();}else{
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
  app.whenReady().then(()=>{
    installProtocol();configureSession();
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {label:'File',submenu:[{role:'quit'}]},
      {label:'Edit',submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]},
      {label:'View',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'},{type:'separator'},{role:'toggleDevTools'}]},
      {label:'Help',submenu:[{label:'About IMPERIA WIRE',click:()=>dialog.showMessageBox({type:'info',title:'About IMPERIA WIRE',message:'IMPERIA WIRE — Desktop preview',detail:`ROTWORKS Software\nVersion ${app.getVersion()}\nElectron ${process.versions.electron}\nFictional roleplay transmission generator.`})}]}
    ]));
    createWindow();
    app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow();});
  }).catch(e=>{dialog.showErrorBox('IMPERIA WIRE startup error',e.message);app.quit();});
  app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
}
