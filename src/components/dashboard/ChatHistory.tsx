"use client";

import { useEffect, useRef, useState } from "react";
import CatSprite from "@/components/cats/CatSprite";
import type { CatWho } from "@/lib/catSprites";
import {
  EMOTION_META,
  NOTE_EMOTIONS,
  isNoteEmotion,
  spriteForEmotion,
  type NoteEmotion,
} from "@/lib/emotions";
import {
  describeMicError,
  pickRecorderMime,
  recorderExt,
  safeStopRecorder,
  throwIfMicUnsupported,
} from "@/lib/recorder";
import { notifyExternalAudio, notifyMicActive } from "@/lib/sounds";

/** Beri tahu MusicProvider saat pesan suara diputar/dijeda agar musik
 *  latar lanjut lagi otomatis setelahnya ("musik nyala terus"). */
const extAudioHandlers = {
  onPlay: () => notifyExternalAudio(true),
  onPause: () => notifyExternalAudio(false),
  onEnded: () => notifyExternalAudio(false),
};

export interface ChatMessage {
  id: string;
  text: string;
  emotion: string | null;
  audioUrl: string | null;
  createdAt: string;
  who: CatWho | null;
  senderName: string;
  isMine: boolean;
}

/**
 * Riwayat percakapan berdua di halaman pengguna penerima.
 * Bubble berwarna sesuai emosi pengirim; sprite mini kucing pengirim
 * memakai ekspresi sesuai emosinya (senang/sedih/capek/malu).
 *
 * Pesan MILIK SENDIRI bisa diedit (teks/emosi, atau rekam ulang untuk
 * voice note) dan dihapus. Pesan pasangan hanya bisa dibaca.
 * Panel ringkas: 30 pesan terakhir, scroll di dalam kotak chat.
 */
export default function ChatHistory({
  messages,
  petId,
  onChanged,
}: {
  messages: ChatMessage[];
  petId: string;
  onChanged: () => void;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [draftEmotion, setDraftEmotion] = useState<NoteEmotion>("senang");
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // --- Rekam ulang voice ---
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const discardRef = useRef(false);
  const [reRecording, setReRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);

  const visible = messages.slice(-30);

  // Scroll HANYA di dalam kotak chat (tidak pernah menggeser halaman).
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (!mountedRef.current) {
      mountedRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (nearBottom) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const openEdit = (m: ChatMessage) => {
    stopReplaceDiscard();
    setEditingId(m.id);
    setDraftText(m.audioUrl && m.text === "🎤 Pesan suara" ? "" : m.text);
    setDraftEmotion(isNoteEmotion(m.emotion) ? m.emotion : "senang");
    setEditError(null);
    setConfirmDelete(false);
  };

  const closeEdit = () => {
    stopReplaceDiscard();
    setEditingId(null);
    setEditError(null);
    setConfirmDelete(false);
  };

  const saveEdit = async (m: ChatMessage) => {
    const text = draftText.trim();
    if (!m.audioUrl && text.length === 0) {
      setEditError("Pesan tidak boleh kosong.");
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/pets/${petId}/messages/${m.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text || "🎤 Pesan suara", emotion: draftEmotion }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menyimpan editan.");
      onChanged();
      setEditingId(null);
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Gagal menyimpan editan.");
    } finally {
      setSaving(false);
    }
  };

  const deleteMessage = async (m: ChatMessage) => {
    setSaving(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/pets/${petId}/messages/${m.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menghapus pesan.");
      onChanged();
      setEditingId(null);
      setConfirmDelete(false);
    } catch (e) {
      setEditError(e instanceof Error ? e.message : "Gagal menghapus pesan.");
    } finally {
      setSaving(false);
    }
  };

  const stopReplaceDiscard = () => {
    if (recorderRef.current && reRecording) {
      discardRef.current = true;
      safeStopRecorder(recorderRef.current);
    }
    setReRecording(false);
  };

  const startReplace = async (m: ChatMessage) => {
    setEditError(null);
    try {
      throwIfMicUnsupported();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickRecorderMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      discardRef.current = false;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        notifyMicActive(false);
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        streamRef.current?.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        setReRecording(false);
        if (discardRef.current) {
          chunksRef.current = [];
          return;
        }
        const type = rec.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size === 0) {
          setEditError("Rekaman kosong, coba lagi ya.");
          return;
        }
        const ext = recorderExt(type);
        const form = new FormData();
        form.set("file", blob, `suara.${ext}`);
        form.set("emotion", draftEmotion);
        if (draftText.trim()) form.set("message", draftText.trim());
        setSaving(true);
        try {
          const res = await fetch(`/api/pets/${petId}/messages/${m.id}/voice`, {
            method: "POST",
            body: form,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error ?? "Gagal mengganti suara.");
          onChanged();
          setEditingId(null);
        } catch (e) {
          setEditError(e instanceof Error ? e.message : "Gagal mengganti suara.");
        } finally {
          setSaving(false);
        }
      };
      recorderRef.current = rec;
      rec.start(250);
      notifyMicActive(true);
      setReRecording(true);
      setRecSeconds(0);
      let count = 0;
      timerRef.current = window.setInterval(() => {
        count += 1;
        setRecSeconds(count);
        if (count >= 30) safeStopRecorder(recorderRef.current);
      }, 1000);
    } catch (e) {
      setEditError(describeMicError(e));
    }
  };

  const renderEditForm = (m: ChatMessage, meta: (typeof EMOTION_META)[NoteEmotion] | null) => (
    <div
      className="border-[3px] px-3 py-2 shadow-[3px_3px_0_#4A3B47] flex-1 min-w-0"
      style={{
        borderColor: meta ? meta.color : "#FFC9DE",
        backgroundColor: meta ? meta.bg : "#FFFBF2",
      }}
    >
      <div className="grid grid-cols-4 gap-1.5 mb-2">
        {NOTE_EMOTIONS.map((e) => {
          const em = EMOTION_META[e];
          const selected = draftEmotion === e;
          return (
            <button
              key={e}
              type="button"
              onClick={() => setDraftEmotion(e)}
              className="pixel-btn font-pixel-body text-base py-1 leading-none"
              style={{
                backgroundColor: selected ? em.color : "#FFFBF2",
                color: selected ? "#FFFFFF" : "#4A3B47",
                borderColor: em.color,
              }}
            >
              {em.glyph} {em.label}
            </button>
          );
        })}
      </div>

      {m.audioUrl ? (
        <div>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio controls preload="metadata" src={m.audioUrl} className="block w-60 max-w-full mb-2" {...extAudioHandlers} />
          <input
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            className="pixel-input font-pixel-body w-full px-3 py-1.5 text-lg leading-none"
            placeholder="Keterangan (opsional)"
            maxLength={80}
          />
          <div className="mt-2">
            {!reRecording ? (
              <button
                type="button"
                onClick={() => void startReplace(m)}
                disabled={saving}
                className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed"
              >
                ● REKAM ULANG SUARA
              </button>
            ) : (
              <button
                type="button"
                onClick={() => safeStopRecorder(recorderRef.current)}
                className="pixel-btn bg-[#4A3B47] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed animate-pulse"
              >
                ■ STOP & SIMPAN ({recSeconds}s / 30s)
              </button>
            )}
          </div>
        </div>
      ) : (
        <textarea
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          className="pixel-input font-pixel-body w-full px-3 py-1.5 text-lg leading-tight resize-none"
          rows={2}
          maxLength={80}
          autoFocus
        />
      )}

      {editError && (
        <p className="font-pixel-body text-lg leading-tight text-[#9B1C31] mt-2">⚠ {editError}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 mt-2.5">
        <button
          type="button"
          disabled={saving || reRecording}
          onClick={() => void saveEdit(m)}
          className="pixel-btn bg-[#FF5C97] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed disabled:opacity-60"
        >
          {saving ? "..." : "SIMPAN"}
        </button>
        <button
          type="button"
          onClick={closeEdit}
          className="pixel-btn bg-[#FFF3EC] text-[#8A6F80] font-pixel text-[8px] px-3 py-2 leading-relaxed"
        >
          BATAL
        </button>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="pixel-btn bg-white text-[#F43F5E] font-pixel text-[8px] px-3 py-2 leading-relaxed ml-auto"
            style={{ borderColor: "#F43F5E" }}
          >
            🗑 HAPUS
          </button>
        ) : (
          <>
            <span className="font-pixel-body text-lg text-[#9B1C31] ml-auto">Yakin hapus?</span>
            <button
              type="button"
              disabled={saving}
              onClick={() => void deleteMessage(m)}
              className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed"
            >
              YA, HAPUS
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="pixel-btn bg-[#FFF3EC] text-[#8A6F80] font-pixel text-[8px] px-3 py-2 leading-relaxed"
            >
              BATAL
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <section className="pixel-card p-4 sm:p-5 animate-fade-in-up" aria-label="Riwayat chat kalian">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed">
          ♥ CHAT KALIAN ♥
        </h3>
        <span className="font-pixel-body text-lg text-[#B08CA0] leading-none flex-none">
          scroll di kotak ini ♥
        </span>
      </div>
      <p className="font-pixel-body text-xl text-[#8A6F80] leading-tight mb-4">
        Semua pesan cinta beremosi kalian tersimpan di sini — pesanmu sendiri bisa
        diedit & dihapus (klik ✎ di pesannya).
      </p>

      <div
        ref={listRef}
        className="max-h-56 sm:max-h-64 overflow-y-auto overscroll-contain space-y-3 pr-1"
      >
        {messages.length === 0 && (
          <p className="font-pixel-body text-xl text-[#B08CA0]">
            Belum ada pesan. Kirim catatan cinta beremosi pertama dari kartu
            pasangan ♥
          </p>
        )}
        {visible.map((m) => {
          const emo = isNoteEmotion(m.emotion) ? m.emotion : null;
          const meta = emo ? EMOTION_META[emo] : null;
          const time = new Date(m.createdAt).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          });
          const editing = editingId === m.id;
          return (
            <div
              key={m.id}
              className={`flex items-end gap-2 ${m.isMine ? "flex-row-reverse" : ""}`}
            >
              {m.who ? (
                <div className="w-10 sm:w-11 flex-none">
                  <CatSprite
                    frameless
                    flip={m.who === "sae"}
                    who={m.who}
                    expression={emo ? spriteForEmotion(m.who, emo) : "senang"}
                  />
                </div>
              ) : (
                <span className="font-pixel-body text-2xl flex-none w-11 text-center">♥</span>
              )}
              {editing ? (
                renderEditForm(m, meta)
              ) : (
                <div
                  className="max-w-[78%] border-[3px] px-3 py-2 shadow-[3px_3px_0_#4A3B47]"
                  style={{
                    borderColor: meta ? meta.color : "#FFC9DE",
                    backgroundColor: meta ? meta.bg : "#FFFBF2",
                  }}
                >
                  {m.audioUrl ? (
                    // eslint-disable-next-line jsx-a11y/media-has-caption
                    <audio controls preload="metadata" src={m.audioUrl} className="block w-60 max-w-full" {...extAudioHandlers} />
                  ) : (
                    <p className="font-pixel-body text-lg sm:text-[21px] leading-[1.05] text-[#4A3B47] break-words">
                      {m.text}
                    </p>
                  )}
                  {m.audioUrl && m.text && m.text !== "🎤 Pesan suara" && (
                    <p className="font-pixel-body text-lg leading-tight text-[#4A3B47] break-words mt-1">
                      {m.text}
                    </p>
                  )}
                  <p className="font-pixel-body text-base leading-none text-[#8A6F80] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>
                      {m.senderName} · {time}
                      {meta && (
                        <span style={{ color: meta.color }}>
                          {" "}· {meta.glyph} {meta.label}
                        </span>
                      )}
                    </span>
                    {m.isMine && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          title="Edit pesan ini"
                          aria-label="Edit pesan ini"
                          className="font-pixel text-[8px] bg-white border-2 border-[#4A3B47] text-[#4A3B47] px-1.5 py-0.5 shadow-[2px_2px_0_#4A3B47] active:translate-y-0.5"
                        >
                          ✎ EDIT
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            openEdit(m);
                            setConfirmDelete(true);
                          }}
                          title="Hapus pesan ini"
                          aria-label="Hapus pesan ini"
                          className="font-pixel text-[8px] bg-white border-2 border-[#F43F5E] text-[#F43F5E] px-1.5 py-0.5 shadow-[2px_2px_0_#F43F5E] active:translate-y-0.5"
                        >
                          🗑 HAPUS
                        </button>
                      </>
                    )}
                  </p>
                </div>
              )}
            </div>
          );
        })}
        <div />
      </div>
      {messages.length > visible.length && (
        <p className="font-pixel-body text-base text-[#B08CA0] leading-none mt-2">
          Menampilkan {visible.length} pesan terakhir — arsip lengkapnya ada di Admin ♥
        </p>
      )}
    </section>
  );
}
