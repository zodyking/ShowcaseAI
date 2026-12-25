// "Sign in with ChatGPT" through OpenAI's DevKit (vendor/chatgpt-devkit, noncommercial license).
// Loaded only when used, so the app runs without it.
import { join } from 'node:path';
import { visit } from '../browse.mjs';
import { STATE, seal, unseal } from '../store.mjs';

let client, missing = false;
async function get() {
  if (client || missing) return client;
  try {
    const { createChatGPT } = await import('../vendor/chatgpt-devkit/index.js');
    client = createChatGPT({
      appId: 'showcaseai', appName: 'ShowcaseAI', sendHostId: true, redirectPort: 0, storageDir: join(STATE, 'account'),
      credentialEncryption: { id: 'showcase-aes-v1', isAvailable: () => true, encrypt: seal, decrypt: unseal },
      openBrowser: (url) => { if (new URL(url).origin !== 'https://auth.openai.com') throw new Error('Unexpected sign-in address'); visit(url); },
    });
  } catch (e) { missing = true; console.error('ChatGPT sign-in is not available:', e.message); }
  return client;
}
const need = async () => { const c = await get(); if (!c) throw new Error('ChatGPT sign-in is not part of this build.'); return c; };
export async function session() { const c = await get(); if (!c) return { status: 'unavailable' }; try { return await c.getSession(); } catch (e) { return { status: 'disconnected', error: { message: e.message } }; } }
export const signIn = async () => (await need()).signIn();
export const cancel = async () => (await get())?.cancelSignIn();
export const signOut = async () => (await get())?.disconnect();
export const models = async () => (await need()).listModels();
export const respond = async (options) => (await need()).streamResponse(options);
