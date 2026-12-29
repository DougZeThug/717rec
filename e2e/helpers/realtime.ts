import type { Page, WebSocketRoute } from '@playwright/test';

/** One row change, as the league's live connection reports it. */
export interface RowChange {
  table: string;
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  record?: Record<string, unknown>;
  old?: Record<string, unknown>;
}

export interface Realtime {
  /** Tells every joined channel that listens to this table and kind of change. */
  send: (change: RowChange) => void;
}

interface Listener {
  id: number;
  event: string;
  schema: string;
  table: string;
  filter?: string;
}

/**
 * A stand-in for the league's live connection, so that a test can be the other
 * phone. Speaks the small part of the protocol that the app uses: join, leave,
 * heartbeat and row changes. It does not apply row filters.
 */
export const serveRealtime = async (page: Page): Promise<Realtime> => {
  const joined = new Map<string, { socket: WebSocketRoute; listeners: Listener[] }>();
  let lastId = 0;
  await page.routeWebSocket(/supabase\.co/, (socket) => {
    socket.onMessage((raw) => {
      if (typeof raw !== 'string') return;
      const [joinRef, ref, topic, event, payload] = JSON.parse(raw) as [
        string | null,
        string | null,
        string,
        string,
        { config?: { postgres_changes?: Omit<Listener, 'id'>[] } },
      ];
      let response = {};
      if (event === 'phx_join') {
        const listeners = (payload.config?.postgres_changes ?? []).map((listener) => ({
          ...listener,
          id: ++lastId,
        }));
        joined.set(topic, { socket, listeners });
        response = { postgres_changes: listeners };
      }
      if (event === 'phx_leave') joined.delete(topic);
      socket.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response }]));
    });
  });
  return {
    send: ({ table, type, record = {}, old = {} }) => {
      for (const [topic, { socket, listeners }] of joined) {
        const ids = listeners
          .filter((item) => item.table === table && ['*', type].includes(item.event))
          .map(({ id }) => id);
        if (ids.length === 0) continue;
        const data = {
          type,
          schema: 'public',
          table,
          commit_timestamp: new Date().toISOString(),
          columns: Object.keys(record).map((name) => ({ name, type: 'text' })),
          record,
          old_record: old,
          errors: null,
        };
        socket.send(JSON.stringify([null, null, topic, 'postgres_changes', { ids, data }]));
      }
    },
  };
};
