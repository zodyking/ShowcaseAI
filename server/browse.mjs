// Opens a page or a folder in the person's own browser or file manager.
import { spawn } from 'node:child_process';
const start = (cmd, args) => spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
export function visit(url) {
  if (!/^https?:$/.test(new URL(url).protocol)) throw new Error('Not a web address');
  if (process.platform === 'win32') start('rundll32.exe', ['url.dll,FileProtocolHandler', url]); else start(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]);
}
export const reveal = (file) => (process.platform === 'win32' ? start('explorer.exe', [`/select,${file}`]) : process.platform === 'darwin' ? start('open', ['-R', file]) : start('xdg-open', [file.replace(/[^/]+$/, '')]));
