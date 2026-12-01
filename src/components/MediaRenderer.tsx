import React, { useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import type { MediaAttachment } from '../types';

interface MediaRendererProps {
  media?: MediaAttachment;
  compact?: boolean;
}

export function isSafeClientMediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed) && !trimmed.includes('..')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      }
    }

    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}`;
    }
    return null;
  } catch {
    return null;
  }
}

export const MediaRenderer: React.FC<MediaRendererProps> = ({ media, compact = false }) => {
  const [zoomed, setZoomed] = useState(false);

  if (!media || !isSafeClientMediaUrl(media.url)) {
    return null;
  }

  const youtubeEmbed = media.kind === 'video' ? getYouTubeEmbedUrl(media.url) : null;

  return (
    <>
      <div
        className={`relative rounded-xl border border-slate-200 bg-slate-50 overflow-hidden ${
          compact ? 'mt-2 max-w-xs' : 'mt-4 max-w-2xl'
        }`}
      >
        {media.kind === 'image' ? (
          <div className="relative group bg-white">
            <img
              src={media.url}
              alt={media.caption || 'Lampiran gambar soal'}
              referrerPolicy="no-referrer"
              onClick={
                compact
                  ? undefined
                  : (e) => {
                      e.stopPropagation();
                      setZoomed(true);
                    }
              }
              className={`w-full object-contain bg-white ${
                compact ? 'max-h-36' : 'max-h-80 cursor-zoom-in'
              }`}
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomed(true);
              }}
              title="Perbesar Gambar"
              className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/90 border border-slate-300 text-slate-700 hover:text-[#007BFF] hover:border-[#007BFF] shadow-xs transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : youtubeEmbed ? (
          <div
            className="w-full aspect-video bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            <iframe
              src={youtubeEmbed}
              title={media.caption || 'Video pembelajaran'}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <video
            src={media.url}
            controls
            playsInline
            preload="metadata"
            onClick={(e) => e.stopPropagation()}
            className={`w-full bg-black ${compact ? 'max-h-40' : 'max-h-80'}`}
          />
        )}

        {media.caption && (
          <div className="px-3 py-1.5 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-600">
            {media.caption}
          </div>
        )}
      </div>

      {zoomed && media.kind === 'image' && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          onClick={(e) => {
            e.stopPropagation();
            setZoomed(false);
          }}
        >
          <div
            className="relative max-w-5xl max-h-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              className="self-end flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200 hover:text-white"
            >
              <X className="w-4 h-4" />
              <span>Tutup</span>
            </button>
            <img
              src={media.url}
              alt={media.caption || 'Pratinjau gambar'}
              referrerPolicy="no-referrer"
              className="max-h-[82vh] max-w-full rounded-xl border border-slate-800 object-contain bg-slate-950"
            />
            {media.caption && (
              <p className="text-xs text-slate-300 text-center">{media.caption}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
};
