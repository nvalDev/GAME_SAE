"use client";

import { useState } from "react";
import { catPhotoSrc, catSpriteSrc, type CatWho } from "@/lib/catSprites";
import {
  EMOTION_META,
  NOTE_EMOTIONS,
  spriteFileForEmotion,
  spriteForEmotion,
  type NoteEmotion,
} from "@/lib/emotions";
import { bumpAssetVersion } from "@/components/cats/CatSprite";

export interface CustomDraft {
  catName: string;
  catPurpose: string;
}

const WHO_LABEL: Record<CatWho, string> = {
  sae: "SAE",
  daniel: "DANIEL",
};

/** Crop gambar menjadi kotak 512px di client (manifest rapi untuk sprite). */
async function toSquareBlob(file: File, mime: string): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia.");
    ctx.imageSmoothingEnabled = false;
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Gagal memproses foto."))),
        mime,
        0.9
      )
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Panel kustomisasi: ganti nama + foto kucing per emosi + foto profil
 * kedua orang tua. Klik thumbnail = pilih file dari perangkat.
 */
export default function CustomizePanel({
  draft,
  onChange,
  onSave,
  onCancel,
  saving,
  error,
  currentWho,
}: {
  draft: CustomDraft;
  onChange: (draft: CustomDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
  /** Kucing milik pengguna yang sedang login (kustomisasi bersifat personal). */
  currentWho: CatWho | null;
}) {
  const set = (patch: Partial<CustomDraft>) => onChange({ ...draft, ...patch });
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadDone, setUploadDone] = useState<string | null>(null);
  const [ver, setVer] = useState(0);

  const startUpload = (target: {
    kind: "sprite" | "photo";
    who: CatWho;
    emotion?: NoteEmotion;
  }) => {
    const key =
      target.kind === "photo"
        ? `photo-${target.who}`
        : `sprite-${target.who}-${target.emotion}`;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      setUploadingKey(key);
      setUploadError(null);
      setUploadDone(null);
      try {
        const mime = target.kind === "photo" ? "image/jpeg" : "image/png";
        const blob = await toSquareBlob(file, mime);
        const form = new FormData();
        form.set("kind", target.kind);
        form.set("who", target.who);
        if (target.emotion) form.set("emotion", target.emotion);
        form.set(
          "file",
          blob,
          target.kind === "photo"
            ? `${target.who}.jpg`
            : spriteFileForEmotion(target.who, target.emotion as NoteEmotion)
        );
        const res = await fetch("/api/cats/photo", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "Upload gagal.");
        }
        setUploadDone(key);
        setVer(Date.now());
        bumpAssetVersion(
          target.kind === "photo"
            ? `photo-${target.who}`
            : `${target.who}-${spriteForEmotion(target.who, target.emotion as NoteEmotion)}`
        );
      } catch (e) {
        setUploadError(e instanceof Error ? e.message : "Upload gagal. Coba lagi.");
      } finally {
        setUploadingKey(null);
      }
    };
    input.click();
  };

  return (
    <section className="pixel-card p-5 sm:p-6 animate-fade-in-up" aria-label="Kustomisasi">
      <h3 className="font-pixel text-[11px] sm:text-xs text-[#D94F7C] leading-relaxed mb-1.5">
        ★ KUSTOMISASI ★
      </h3>
      <p className="font-pixel-body text-xl text-[#8A6F80] leading-tight mb-5">
        Setiap orang punya kucingnya sendiri di panggung ini (kucing Daniel &
        kucing SAE) — di sini hanya nama, foto kucingmu, dan foto profilmu sendiri
        yang bisa kamu ganti. Milik pasangan tidak ikut berubah ♥
      </p>

      {/* Nama */}
      <div className="grid sm:grid-cols-2 gap-5">
        <div>
          <label
            htmlFor="rename-name"
            className="font-pixel block text-[9px] sm:text-[10px] text-[#8A6F80] mb-2.5 leading-relaxed"
          >
            ♥ NAMA KUCINGMU (MAKS 20 KARAKTER)
          </label>
          <input
            id="rename-name"
            value={draft.catName}
            onChange={(e) => set({ catName: e.target.value })}
            className="pixel-input font-pixel-body w-full px-4 py-2.5 text-[22px] leading-none"
            placeholder="Mis: Mochi"
            maxLength={20}
          />
        </div>
        <div>
          <label
            htmlFor="rename-nickname"
            className="font-pixel block text-[9px] sm:text-[10px] text-[#8A6F80] mb-2.5 leading-relaxed"
          >
            ★ TUJUAN KUCINGMU (MAKS 40 KARAKTER)
          </label>
          <input
            id="rename-nickname"
            value={draft.catPurpose}
            onChange={(e) => set({ catPurpose: e.target.value })}
            className="pixel-input font-pixel-body w-full px-4 py-2.5 text-[22px] leading-none"
            placeholder='Mis: "Menjaga hati pemiliknya"'
            maxLength={40}
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="pixel-error mt-5 px-4 py-2.5 font-pixel-body text-xl leading-tight">
          ⚠ {error}
        </div>
      )}
      <div className="flex flex-wrap gap-3 mt-5">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="pixel-btn font-pixel bg-[#FF5C97] text-white text-[10px] sm:text-xs px-5 py-3.5 leading-relaxed flex-1 sm:flex-none"
        >
          {saving ? "MENYIMPAN..." : "SIMPAN NAMAMU ♥"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="pixel-btn font-pixel bg-[#FFF3EC] text-[#8A6F80] text-[10px] sm:text-xs px-5 py-3.5 leading-relaxed flex-1 sm:flex-none"
        >
          BATAL
        </button>
      </div>

      {/* Foto kucing per emosi */}
      <div className="mt-6 pt-5 border-t-[3px] border-dashed border-[#FFC9DE]">
        <p className="font-pixel text-[9px] sm:text-[10px] text-[#8A6F80] mb-1.5 leading-relaxed">
          ◆ FOTO KUCINGMU PER EMOSI — KLIK THUMBNAIL UNTUK MENGGANTI
        </p>
        <p className="font-pixel-body text-lg text-[#B08CA0] leading-tight mb-4">
          Foto otomatis dipotong kotak. Ekspresi ini yang tampil saat emosi itu dikirim.
        </p>
        {!currentWho && (
          <p className="font-pixel-body text-lg text-[#B08CA0] leading-tight mb-4">
            Kustomisasi foto personal hanya tersedia untuk akun Daniel / SAE.
          </p>
        )}
        {(currentWho ? [currentWho] : []).map((who) => (
          <div key={who} className="mb-4">
            <p className="font-pixel-body text-xl leading-none text-[#4A3B47] mb-2">
              Kucing {WHO_LABEL[who]}
            </p>
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {NOTE_EMOTIONS.map((e) => {
                const meta = EMOTION_META[e];
                const key = `sprite-${who}-${e}`;
                const src = catSpriteSrc(who, spriteForEmotion(who, e));
                const fileSrc = src;
                return (
                  <button
                    key={e}
                    type="button"
                    disabled={uploadingKey === key}
                    onClick={() => startUpload({ kind: "sprite", who, emotion: e })}
                    title={`Ganti foto ${meta.label.toLowerCase()} kucing ${WHO_LABEL[who]}`}
                    className="pixel-btn relative p-0 overflow-hidden bg-white"
                    style={{ borderColor: meta.color }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`${fileSrc}?v=${ver}`}
                      alt={`Kucing ${WHO_LABEL[who]} — ${meta.label}`}
                      draggable={false}
                      className="pixel-img block w-full aspect-square object-contain bg-[#FFF0F5]"
                    />
                    <span
                      className="font-pixel-body absolute bottom-0 inset-x-0 text-base leading-none text-white py-0.5"
                      style={{ backgroundColor: meta.color }}
                    >
                      {uploadingKey === key ? "..." : `${meta.glyph} ${meta.label}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Foto profil kedua orang tua */}
      <div className="mt-2 pt-5 border-t-[3px] border-dashed border-[#FFC9DE]">
        <p className="font-pixel text-[9px] sm:text-[10px] text-[#8A6F80] mb-1.5 leading-relaxed">
          ♥ FOTO PROFILMU (ORANG TUA KUCING) — KLIK UNTUK MENGGANTI
        </p>
        <p className="font-pixel-body text-lg text-[#B08CA0] leading-tight mb-4">
          Tampil di chip foto panggung & kartu progress. Dipotong kotak fokus tengah.
        </p>
        <div className="flex flex-wrap gap-3">
          {(currentWho ? [currentWho] : []).map((who) => {
            const key = `photo-${who}`;
            return (
              <button
                key={who}
                type="button"
                disabled={uploadingKey === key}
                onClick={() => startUpload({ kind: "photo", who })}
                title={`Ganti foto profil ${WHO_LABEL[who]}`}
                className="pixel-btn relative p-0 overflow-hidden bg-white w-28"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`${catPhotoSrc(who)}?v=${ver}`}
                  alt={`Foto profil ${WHO_LABEL[who]}`}
                  draggable={false}
                  className="pixel-img block w-full aspect-square object-cover"
                />
                <span className="font-pixel-body block text-base leading-none text-white bg-[#FF5C97] py-1">
                  {uploadingKey === key ? "MEMUAT..." : `★ ${WHO_LABEL[who]} — GANTI`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {uploadError && (
        <div role="alert" className="pixel-error mt-5 px-4 py-2.5 font-pixel-body text-xl leading-tight">
          ⚠ {uploadError}
        </div>
      )}
      {uploadDone && (
        <div className="mt-5 border-[3px] border-[#2BB87E] bg-[#E2F8EE] shadow-[4px_4px_0_#2BB87E] px-4 py-2.5 font-pixel-body text-xl leading-tight text-[#14532d]">
          ♥ Foto tersimpan! Langsung berubah di panggung tanpa muat ulang ♥
        </div>
      )}
    </section>
  );
}
