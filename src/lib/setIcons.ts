/// <reference types="vite/client" />
const modules = import.meta.glob('../assets/set-icons/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const ICONS: Record<string, string> = {};
for (const [path, url] of Object.entries(modules)) {
  const base = path.split('/').pop()!.replace(/\.webp$/, '');
  ICONS[base.toLowerCase()] = url;
}

/** Icon URL for a drive disc set key (undefined when no icon was downloaded). */
export function setIconUrl(setKey: string): string | undefined {
  return (
    ICONS[setKey.toLowerCase()] ??
    ICONS[setKey.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()]
  );
}
