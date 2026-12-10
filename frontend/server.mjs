import { server } from './build/index.js';
import { attachCardstationWsProxy } from './ws-proxy.mjs';

attachCardstationWsProxy(server, process.env.API_INTERNAL_URL || 'http://127.0.0.1:3001');
