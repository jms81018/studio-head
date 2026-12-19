import { useEffect, useState } from 'react';
import { desktop } from '../platform/desktop';

/** Desktop only: where the game keeps saves and mods on this computer. */
export function useFolders() {
  const [folders, setFolders] = useState<{ root: string; saves: string; mods: string } | null>(null);
  useEffect(() => { void desktop?.info().then((i) => setFolders(i.folders)); }, []);
  return folders;
}

export function openFolder(kind: 'saves' | 'mods') {
  desktop?.openFolder(kind).catch((e: Error) => alert(`Couldn't open the folder: ${e.message}`));
}

/** "Saves folder" and "Mods folder" buttons; nothing in the browser build. */
export function FolderButtons({ className = 'h-btn ghost' }: { className?: string }) {
  const folders = useFolders();
  if (!desktop) return null;
  return (
    <>
      <button className={className} onClick={() => openFolder('saves')} title={folders?.saves}>Saves folder</button>
      <button className={className} onClick={() => openFolder('mods')} title={folders?.mods}>Mods folder</button>
    </>
  );
}
