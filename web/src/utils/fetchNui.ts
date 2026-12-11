import { networkBlock, showNetworkNotice } from '../stores/signal';
import { isEnvBrowser } from './misc';

export async function fetchNui<T = any>(eventName: string, data?: any, mockData?: T): Promise<T> {
  // No bars (or Airplane mode) for this app: refuse before it reaches Lua, as codem.
  const blocked = networkBlock(eventName);
  if (blocked) {
    showNetworkNotice(blocked);
    throw new Error(`NUI callback ${eventName} blocked (${blocked})`);
  }

  if (isEnvBrowser() && mockData !== undefined) return mockData;

  const options = {
    method: 'post',
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(data),
  };

  const resourceName = (window as any).GetParentResourceName
    ? (window as any).GetParentResourceName()
    : 'nui-frame-app';

  const resp = await fetch(`https://${resourceName}/${eventName}`, options);

  if (!resp.ok) throw new Error(`NUI callback ${eventName} failed (${resp.status})`);
  return resp.json();
}
