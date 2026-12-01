import React, { useRef, useState } from 'react';
import { Film, Image as ImageIcon, Link2, Loader2, Trash2, Upload } from 'lucide-react';
import { api } from '../../lib/api';
import type { MediaAttachment } from '../../types';
import { isSafeClientMediaUrl, MediaRenderer } from '../MediaRenderer';

interface MediaInputProps {
  value?: MediaAttachment;
  onChange: (media?: MediaAttachment) => void;
  label?: string;
  compact?: boolean;
}

const MAX_CLIENT_BYTES = 25 * 1024 * 1024;

function detectMediaKindFromUrl(url: string): 'image' | 'video' {
  const lower = url.toLowerCase();
  if (
    lower.includes('youtube.com/') ||
    lower.includes('youtu.be/') ||
    /\.(mp4|webm|mov|ogg)(\?.*)?$/.test(lower)
  ) {
    return 'video';
  }
  return 'image';
}

export const MediaInput: React.FC<MediaInputProps> = ({
  value,
  onChange,
  label,
  compact = false,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [urlMode, setUrlMode] = useState(false);
  const [urlDraft, setUrlDraft] = useState(value?.url || '');
  const [kindDraft, setKindDraft] = useState<'image' | 'video'>(value?.kind || 'image');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    if (file.size > MAX_CLIENT_BYTES) {
      setError('Ukuran file maksimal 25 MB.');
      return;
    }

    setUploading(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file media.'));
        reader.readAsDataURL(file);
      });

      const uploaded = await api.uploadMedia({
        filename: file.name,
        mimeType: file.type,
        base64Data,
      });

      onChange({
        kind: uploaded.kind,
        url: uploaded.url,
        caption: value?.caption,
      });
      setUrlMode(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah media.');
    } finally {
      setUploading(false);
    }
  };

  const applyExternalUrl = () => {
    setError(null);
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      onChange(undefined);
      setUrlMode(false);
      return;
    }
    if (!isSafeClientMediaUrl(trimmed)) {
      setError('Gunakan tautan http:// atau https:// yang valid.');
      return;
    }
    onChange({
      kind: kindDraft,
      url: trimmed,
      caption: value?.caption,
    });
    setUrlMode(false);
  };

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {label && <label className="block text-xs font-medium text-slate-700">{label}</label>}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
        onChange={handleFileSelected}
        className="hidden"
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#007BFF]" />
          ) : (
            <Upload className="w-3.5 h-3.5 text-[#007BFF]" />
          )}
          <span>{uploading ? 'Mengunggah...' : 'Upload Gambar / Video'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setUrlDraft(value?.url || '');
            setKindDraft(value?.kind || 'image');
            setUrlMode((prev) => !prev);
            setError(null);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
        >
          <Link2 className="w-3.5 h-3.5 text-slate-500" />
          <span>{urlMode ? 'Tutup URL' : 'Tempel URL / YouTube'}</span>
        </button>

        {value?.url && (
          <button
            type="button"
            onClick={() => {
              onChange(undefined);
              setUrlDraft('');
              setError(null);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-medium text-rose-700 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus Media</span>
          </button>
        )}
      </div>

      {urlMode && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
          <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setKindDraft('image')}
              className={`flex items-center gap-1 px-2.5 py-1.5 ${
                kindDraft === 'image'
                  ? 'bg-[#007BFF] text-white font-semibold'
                  : 'bg-white text-slate-600'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Gambar</span>
            </button>
            <button
              type="button"
              onClick={() => setKindDraft('video')}
              className={`flex items-center gap-1 px-2.5 py-1.5 ${
                kindDraft === 'video'
                  ? 'bg-[#007BFF] text-white font-semibold'
                  : 'bg-white text-slate-600'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
          </div>
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => {
              const nextUrl = e.target.value;
              setUrlDraft(nextUrl);
              setKindDraft(detectMediaKindFromUrl(nextUrl));
            }}
            placeholder="https://... (gambar, .mp4, atau YouTube)"
            className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#007BFF] focus:outline-none"
          />
          <button
            type="button"
            onClick={applyExternalUrl}
            className="px-3 py-1.5 rounded-lg bg-[#007BFF] hover:bg-[#0069D9] text-white text-xs font-bold"
          >
            Pasang
          </button>
        </div>
      )}

      {error && <p className="text-xs text-rose-600">{error}</p>}

      {value?.url && (
        <div className="space-y-1.5">
          <MediaRenderer media={value} compact />
          {!compact && (
            <input
              type="text"
              value={value.caption || ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  caption: e.target.value,
                })
              }
              placeholder="Keterangan media (opsional)..."
              className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#007BFF] focus:outline-none"
            />
          )}
        </div>
      )}
    </div>
  );
};
