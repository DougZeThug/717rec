import { useCallback, useRef, useState } from 'react';

import { buildLogoResolver } from '@/components/admin/weekly-content/export/inlineImages';
import { useGraphicExport } from '@/components/admin/weekly-content/export/useGraphicExport';
import { errorLog } from '@/utils/logger';
import type { SeasonCard, SeasonCardOption } from '@/utils/seasonCard/buildSeasonCard';

/** What one picture shows, kept from the press on: the reader may pick other words. */
interface Picture {
  card: SeasonCard;
  option: SeasonCardOption;
  asOf: string;
}

interface ShareInput {
  picture: Picture;
  /** The words of the card, without the address. */
  message: string;
  url: string;
  /** Without the .png extension. */
  fileName: string;
  logoUrl: string | null;
}

/** What to tell the reader after a press. */
export type ShareStatus =
  | 'idle'
  | 'working'
  | 'ready'
  | 'saved'
  | 'words-only'
  | 'copied'
  | 'no-picture'
  | 'no-share'
  | 'no-copy';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

const errorName = (error: unknown) => (error instanceof Error ? error.name : '');

const toFile = async (dataUrl: string, fileName: string): Promise<File> => {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], `${fileName}.png`, { type: 'image/png' });
};

/**
 * Share, save and copy for one season card. Nothing leaves the phone by itself:
 * the system's share sheet asks who gets it. The picture is made on the first
 * press that needs it, and the words and the link work without it.
 */
export const useSeasonCardShare = ({ picture, message, url, fileName, logoUrl }: ShareInput) => {
  const { capture, download } = useGraphicExport();
  const nodeRef = useRef<HTMLDivElement | null>(null);
  /** The last picture, with everything it was made from. */
  const made = useRef<{ key: string; dataUrl: string } | null>(null);
  // The whole card: a correction can swap two results and keep the record.
  const key = JSON.stringify([picture, logoUrl]);
  const [said, setSaid] = useState<{ key: string; status: ShareStatus }>({ key, status: 'idle' });
  // Other words or a corrected record: what was said about the old card is over.
  const saidHere = said.key === key ? said.status : 'idle';
  const setStatus = useCallback((next: ShareStatus) => setSaid({ key, status: next }), [key]);
  /** Set while the full-size copy is mounted for the capture. */
  const [drawing, setDrawing] = useState<(Picture & { logoSrc: string | null }) | null>(null);
  /** One picture at a time: a second one would take the first one's copy away. */
  const [isWorking, setIsWorking] = useState(false);

  const makePicture = useCallback(async (): Promise<string | null> => {
    if (made.current?.key === key) return made.current.dataUrl;
    setIsWorking(true);
    try {
      const resolveLogo = await buildLogoResolver([logoUrl]);
      setDrawing({ ...picture, logoSrc: resolveLogo(logoUrl) });
      await nextFrame();
      await nextFrame();
      if (!nodeRef.current) return null;
      const dataUrl = await capture(nodeRef.current);
      made.current = { key, dataUrl };
      return dataUrl;
    } catch (error) {
      errorLog('Season card: the picture could not be made', error);
      return null;
    } finally {
      setDrawing(null);
      setIsWorking(false);
    }
  }, [capture, key, logoUrl, picture]);

  const save = useCallback(async () => {
    const dataUrl = await makePicture();
    if (dataUrl) download(dataUrl, fileName);
    setStatus(dataUrl ? 'saved' : 'no-picture');
  }, [makePicture, download, fileName, setStatus]);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(`${message}\n${url}`);
      setStatus('copied');
    } catch {
      setStatus('no-copy');
    }
  }, [message, url, setStatus]);

  const share = useCallback(async () => {
    const words = { text: message, url };
    const dataUrl = await makePicture();
    try {
      const files = dataUrl ? [await toFile(dataUrl, fileName)] : [];
      const withPicture = { ...words, files };
      const canSendPicture = files.length > 0 && Boolean(navigator.canShare?.(withPicture));
      await navigator.share(canSendPicture ? withPicture : words);
      setStatus(canSendPicture ? 'idle' : 'words-only');
    } catch (error) {
      // Closed by the reader: nothing went wrong, and nothing was sent.
      if (errorName(error) === 'AbortError') setStatus('idle');
      // The picture took longer than the phone allows after one press. It is
      // made now, so the next press opens the share sheet at once.
      else if (errorName(error) === 'NotAllowedError' && dataUrl) setStatus('ready');
      else setStatus('no-share');
    }
  }, [message, url, makePicture, fileName, setStatus]);

  return {
    nodeRef,
    drawing,
    isWorking,
    status: isWorking ? ('working' as const) : saidHere,
    canShare: typeof navigator.share === 'function',
    save,
    copy,
    share,
  };
};
