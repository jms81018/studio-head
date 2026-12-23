/** Preload: exposes window.studioHead to the game window. No Node access leaks past this. */
import { contextBridge, ipcRenderer } from 'electron';
import type { StudioHeadBridge } from '../desktop/bridge';

const call = (ch: string, ...args: unknown[]) => ipcRenderer.invoke(ch, ...args);

const bridge: StudioHeadBridge = {
  desktop: true,
  info: () => call('sh:info'),
  mods: {
    listPackDirs: () => call('sh:mods:dirs'),
    listFiles: (dir) => call('sh:mods:files', dir),
    readText: (dir, path) => call('sh:mods:read', dir, path),
    writeEditMod: (dir, files, images) => call('sh:mods:write-edit', dir, files, images),
    writeMyPictures: (images, credits, remove) => call('sh:mods:write-pictures', images, credits, remove),
  },
  saves: {
    list: () => call('sh:saves:list'),
    read: (slot) => call('sh:saves:read', slot),
    write: (slot, save) => call('sh:saves:write', slot, save),
    remove: (slot) => call('sh:saves:remove', slot),
  },
  openFolder: (kind) => call('sh:open', kind),
  quit: () => call('sh:quit'),
};

contextBridge.exposeInMainWorld('studioHead', bridge);
