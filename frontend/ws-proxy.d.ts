import type { Server } from 'node:http';

export const CARDSTATION_WS_PATH: string;
export function attachCardstationWsProxy(server: Server, apiUrl: string): void;
