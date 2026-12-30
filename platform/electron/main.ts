/**
 * Electron main process. Only glue lives here: the real work (folders, mods, saves) is in
 * platform/desktop and platform/node, which the regular test suite covers without Electron.
 *
 * Steam is deliberately not wired yet (after version one, see docs/desktop-and-steam.md).
 */
import { GAME_TITLE } from '../title';
import { app, BrowserWindow, ipcMain, net, protocol, shell } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { desktopApi } from '../desktop/api';
import { MOD_SCHEME } from '../desktop/bridge';
import { desktopFolders, ensureFolders } from '../desktop/folders';
import { insideRoot } from '../desktop/modsSource';

// Tests and power users can point the game at another folder.
const folders = desktopFolders(app.getPath('documents'), process.env.STUDIO_HEAD_HOME);
const api = desktopApi(folders);

// A game doesn't need Chromium's background component downloads.
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

protocol.registerSchemesAsPrivileged([
  { scheme: MOD_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: GAME_TITLE,
    icon: join(__dirname, '../dist/icon.png'),
    backgroundColor: '#0a0808',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Keep drawing when another window covers part of the game: otherwise bars, photos and pages can stay blank until you scroll.
      backgroundThrottling: false,
    },
  });
  // Links open in the player's browser, never inside the game window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  const devUrl = process.env.STUDIO_HEAD_DEV_URL;
  if (devUrl) void win.loadURL(devUrl);
  else void win.loadFile(join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(async () => {
  await ensureFolders(folders);

  // studio-mod://pack/<mod folder>/<file>: images and fonts from the mods folder.
  protocol.handle(MOD_SCHEME, (req) => {
    try {
      const url = new URL(req.url);
      const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      if (url.hostname !== 'pack' || parts.length < 2) return new Response('not found', { status: 404 });
      return net.fetch(pathToFileURL(insideRoot(folders.mods, ...parts)).toString());
    } catch {
      return new Response('forbidden', { status: 403 });
    }
  });

  ipcMain.handle('sh:info', () => api.info());
  ipcMain.handle('sh:mods:dirs', () => api.mods.listPackDirs());
  ipcMain.handle('sh:mods:files', (_e, dir: string) => api.mods.listFiles(dir));
  ipcMain.handle('sh:mods:read', (_e, dir: string, path: string) => api.mods.readText(dir, path));
  ipcMain.handle('sh:mods:write-edit', (_e, dir: string, files: Record<string, string>, images: Record<string, Uint8Array>) => api.writeEditMod(dir, files, images ?? {}));
  ipcMain.handle('sh:mods:write-pictures', (_e, images: Record<string, Uint8Array>, credits: Parameters<typeof api.writeMyPictures>[1], remove: string[]) => api.writeMyPictures(images ?? {}, credits ?? {}, remove ?? []));
  ipcMain.handle('sh:saves:list', () => api.saves.list());
  ipcMain.handle('sh:saves:read', (_e, slot: string) => api.saves.read(slot));
  ipcMain.handle('sh:saves:write', (_e, slot: string, save) => api.saves.write(slot, save));
  ipcMain.handle('sh:saves:remove', (_e, slot: string) => api.saves.remove(slot));
  ipcMain.handle('sh:quit', () => { app.quit(); });
  ipcMain.handle('sh:open', async (_e, kind: string) => {
    const err = await shell.openPath(api.folderFor(kind));
    if (err) throw new Error(err);
  });

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
