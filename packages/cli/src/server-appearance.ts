// The view server's look (V119, decision 1261): `/api/appearance`, the background, the glass, the
// accent and the window's buttons kept for this machine; the person's own picture; and each page
// sent with them, right at its first paint.
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  MAX_PICTURE_BODY,
  parseAppearanceChange,
  parseOwnPicture,
  withAppearance,
  type AppearanceService,
} from '@symbiote/nexus/appearance';
import type { ServerContext } from './server-context.js';
import { json, read, send, TYPES, type ServerHttp } from './server-http.js';

/** The look's routes, and what a page and its pictures are sent with. */
export function serverAppearance(
  { options }: { options: Pick<ServerContext['options'], 'appearance'> },
  { written }: Pick<ServerHttp, 'written'>,
) {
  const { appearance } = options;

  /** `GET`; `POST { background?, glass?, accent?, buttons? }`; `POST …/picture { dark, light, tile }`. */
  async function appearanceApi(
    req: IncomingMessage,
    res: ServerResponse,
    path: string,
    service: AppearanceService,
  ): Promise<void> {
    if (path === '/api/appearance/picture') {
      return written(
        req,
        res,
        parseOwnPicture,
        async (picture) => json(res, 200, await service.setPicture(picture)),
        MAX_PICTURE_BODY,
      );
    }
    if (path !== '/api/appearance') return send(res, 404, 'not found');
    if (req.method === 'GET') return read(req, res, () => service.read());
    return written(req, res, parseAppearanceChange, async (change) => {
      try {
        json(res, 200, await service.set(change));
      } catch (error) {
        json(res, 409, { error: (error as Error).message });
      }
    });
  }

  /** The page with the look in it; as it is without a settings folder. */
  async function withLook(page: string): Promise<string> {
    return appearance ? withAppearance(page, await appearance.read()) : page;
  }

  /** Whether `relative` is one of the person's own copies, and then sent. */
  async function ownPicture(res: ServerResponse, relative: string): Promise<boolean> {
    const name = /^backgrounds\/(own-[a-z]+\.webp)$/.exec(relative)?.[1];
    const bytes = name && (await appearance?.picture(name));
    if (!bytes) return false;
    send(res, 200, bytes, TYPES['.webp']);
    return true;
  }

  return { appearance, appearanceApi, withLook, ownPicture };
}

export type ServerAppearance = ReturnType<typeof serverAppearance>;
