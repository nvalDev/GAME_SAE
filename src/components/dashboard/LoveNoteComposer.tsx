"use client";

import { useEffect, useRef, useState } from "react";
import { EMOTION_META, NOTE_EMOTIONS, type NoteEmotion } from "@/lib/emotions";
import { DANIEL_TO_SAE_LINES, SAE_TO_DANIEL_LINES, pickLine } from "@/lib/loveLines";
import { playCatSound, notifyMicActive } from "@/lib/sounds";
import {
  describeMicError,
  pickRecorderMime,
  recorderExt,
  safeStopRecorder,
  throwIfMicUnsupported,
} from "@/lib/recorder";
import type { CatWho } from "@/lib/catSprites";

/**
 * Kirim catatan cinta + pesan suara ke pasangan.
 * Dulunya menempel di kartu progress pasangan (membuat kartu itu sangat
 * panjang & membingungkan) — kini punya tempat sendiri di halaman
 * Catatan, di atas arsip chat. Fungsi sama persis, hanya dipindah.
 */
export default function LoveNoteComposer({
  recipientWho,
  loveNote,
  onSendNote,
  onSendVoice,
}: {
  /** Pasangan penerima (untuk bank kata acak Daniel↔SAE). */
  recipientWho: CatWho;
  /** Catatan cinta terakhir yang tampil menempel (pet.loveNote). */
  loveNote?: string | null;
  onSendNote: (note: string, emotion: NoteEmotion) => Promise<void>;
  onSendVoice: (blob: Blob, ext: string, emotion: NoteEmotion) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [emotion, setEmotion] = useState<NoteEmotion>("senang");
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      notifyMicActive(false);
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const send = async () => {
    const trimmed = note.trim();
    if (!trimmed) return;
    setNoteError(null);
    setSending(true);
    try {
      await onSendNote(trimmed, emotion);
      setNote("");
    } catch (e) {
      setNoteError(e instanceof Error ? e.message : "Gagal mengirim catatan.");
    } finally {
      setSending(false);
    }
  };

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startRecording = async () => {
    setVoiceError(null);
    try {
      throwIfMicUnsupported();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickRecorderMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        // Mikrofon bebas lagi — MusicProvider akan melanjutkan musiknya.
        notifyMicActive(false);
        stopTracks();
        setRecording(false);
        const type = rec.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size === 0) {
          setVoiceError("Rekaman kosong, coba rekam lagi ya.");
          return;
        }
        const ext = recorderExt(type);
        setSendingVoice(true);
        try {
          await onSendVoice(blob, ext, emotion);
        } catch (e) {
          setVoiceError(e instanceof Error ? e.message : "Gagal mengirim pesan suara.");
        } finally {
          setSendingVoice(false);
        }
      };
      recorderRef.current = rec;
      // timeslice 250ms: chunk terkumpul berkala (rekaman pendek tetap aman)
      rec.start(250);
      // Selama mikrofon aktif, provider musik tidak melawan sesi audio
      // (musik lanjut lagi otomatis begitu rekaman berhenti).
      notifyMicActive(true);
      setRecording(true);
      setRecSeconds(0);
      let count = 0;
      timerRef.current = window.setInterval(() => {
        count += 1;
        setRecSeconds(count);
        if (count >= 30) safeStopRecorder(recorderRef.current);
      }, 1000);
    } catch (e) {
      stopTracks();
      setVoiceError(describeMicError(e));
    }
  };

  const stopRecording = () => {
    safeStopRecorder(recorderRef.current);
  };

  return (
    <div className="pixel-card p-4 sm:p-5 mb-4">
      <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-2">
        💌 KIRIM CATATAN BUAT DIA
      </h3>

      <p className="font-pixel block text-[9px] text-[#8A6F80] mb-2 leading-relaxed">
        ◆ PILIH EMOSIMU — BIAR KUCINGMU IKUT MERASAKANNYA ♥
      </p>
      <div className="grid grid-cols-4 gap-2 mb-3" role="radiogroup" aria-label="Pilih emosi">
        {NOTE_EMOTIONS.map((e) => {
          const meta = EMOTION_META[e];
          const selected = emotion === e;
          return (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setEmotion(e)}
              className="pixel-btn font-pixel-body text-base sm:text-lg py-1.5 leading-none"
              style={{
                backgroundColor: selected ? meta.color : "#FFFBF2",
                color: selected ? "#FFFFFF" : "#4A3B47",
                borderColor: meta.color,
              }}
            >
              {meta.glyph} {meta.label}
            </button>
          );
        })}
      </div>

      <label className="font-pixel block text-[9px] text-[#8A6F80] mb-2">
        ♥ CATATAN CINTA UNTUK DIA
      </label>
      <div className="flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void send()}
          className="pixel-input font-pixel-body flex-1 min-w-0 px-3 py-2 text-xl leading-none"
          placeholder="Kirim cinta... e.g. 'Selamat makan sayang!'"
          maxLength={80}
        />
        <button
          onClick={() => void send()}
          disabled={sending}
          className="pixel-btn bg-[#FF5C97] text-white font-pixel text-[9px] px-3 flex-none"
        >
          {sending ? "..." : "KIRIM"}
        </button>
      </div>

      {/* Kata-kata siap pakai untuk dia (Daniel->SAE / SAE->Daniel) —
          tinggal acak, boleh diedit dulu sebelum dikirim. */}
      <button
        type="button"
        onClick={() => {
          const bank = recipientWho === "sae" ? DANIEL_TO_SAE_LINES : SAE_TO_DANIEL_LINES;
          setNote(pickLine(bank, note));
          setEmotion(Math.random() < 0.5 ? "senang" : "malu");
          setNoteError(null);
          playCatSound("gombal"); // cihuy~ momen gombal buat dia ♥
        }}
        className="pixel-btn bg-[#A183F5] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed mt-2"
        title="Isi catatan dengan kata manis acak buat dia"
      >
        ♥ KATA BUAT DIA — ACAK
      </button>

      {noteError && (
        <div role="alert" className="pixel-error mt-3 px-3 py-2 font-pixel-body text-lg leading-tight">
          ⚠ {noteError}
        </div>
      )}

      {loveNote && (
        <div className="mt-3 border-[3px] border-[#FF7BAB] bg-[#FFF0F6] shadow-[4px_4px_0_#FF7BAB] px-3 py-2 font-pixel-body text-xl leading-tight text-[#D94F7C]">
          ♥ {loveNote}
        </div>
      )}

      <p className="font-pixel-body text-lg leading-none text-[#B08CA0] mt-2">
        Bebas kirim kapan aja, pelan-pelan aja ya ♥ Semua pesan + emosi masuk rekap bulanan.
      </p>

      {/* Pesan suara ke pasangan */}
      <div className="mt-4 pt-3 border-t-[3px] border-dashed border-[#FFC9DE]">
        <p className="font-pixel block text-[9px] text-[#8A6F80] mb-2 leading-relaxed">
          ● PESAN SUARA KE DIA (MAKS 30 DETIK)
        </p>
        {!recording ? (
          <button
            type="button"
            onClick={() => void startRecording()}
            disabled={sendingVoice}
            className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[9px] px-4 py-3 leading-relaxed"
          >
            {sendingVoice ? "MENGIRIM..." : "● REKAM SUARA"}
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="pixel-btn bg-[#4A3B47] text-white font-pixel text-[9px] px-4 py-3 leading-relaxed animate-pulse"
          >
            ■ STOP &amp; KIRIM ({recSeconds}s / 30s)
          </button>
        )}
        {voiceError && (
          <div role="alert" className="pixel-error mt-3 px-3 py-2 font-pixel-body text-lg leading-tight">
            ⚠ {voiceError}
          </div>
        )}
        <p className="font-pixel-body text-base leading-none text-[#B08CA0] mt-2">
          Emosi yang dipilih di atas ikut terbawa ke pesan suara ♥
        </p>
      </div>
    </div>
  );
}
