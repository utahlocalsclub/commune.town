import { createClient } from '@base44/sdk';
import { appParams } from '@/lib/app-params';
import { wrapEntitiesWithTeamScope, setLayerClient } from '@/lib/teamDataLayer';

const { appId, token, functionsVersion, appBaseUrl } = appParams;

//Create a client with authentication required
const client = createClient({
  appId,
  token,
  functionsVersion,
  serverUrl: '',
  requiresAuth: false,
  appBaseUrl
});

// Personal vs Team Workspace separation (see lib/teamDataLayer.js): while the
// app is switched to the Team Workspace, scoped entities route through the
// workspaceQuery backend function so team data and personal data never mix.
// In Personal mode every call passes straight through unchanged.
//
// The client is exposed through a Proxy (instead of a property assignment on
// the SDK object) so the wrapped entities are always what app code receives,
// no matter how the SDK defines its `entities` property.
const wrappedEntities = wrapEntitiesWithTeamScope(client);
// Ad-hoc callers (countAccurate, dashboard cards) use this client to run
// team-scoped queries through the workspaceQuery function.
setLayerClient(client);
const boundCache = new Map();

export const base44 = new Proxy(client, {
  get(target, prop) {
    if (prop === 'entities') return wrappedEntities;
    const value = target[prop];
    if (typeof value !== 'function') return value;
    if (!boundCache.has(prop)) boundCache.set(prop, value.bind(target));
    return boundCache.get(prop);
  },
});