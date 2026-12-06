"use client";

import { useEffect, useRef, useState } from "react";
import {
  CAT_EXPRESSION_LABEL,
  catWhoFromUser,
  expressionForCat,
  type CatWho,
} from "@/lib/catSprites";
import {
  EMOTION_META,
  NOTE_EMOTIONS,
  emptyEmotionCounts,
  type NoteEmotion,
} from "@/lib/emotions";
import ParentPhoto from "@/components/cats/ParentPhoto";
import { DAILY_COMFORT_LIMITS, DAILY_STRAIN_LIMITS, type PetAction } from "@/lib/constants";
import { computeDailyContribution } from "@/lib/gameLogic";
import { DANIEL_TO_SAE_LINES, SAE_TO_DANIEL_LINES, pickLine } from "@/lib/loveLines";
import { playCatSound } from "@/lib/sounds";
import {
  describeMicError,
  pickRecorderMime,
  recorderExt,
  safeStopRecorder,
  throwIfMicUnsupported,
} from "@/lib/recorder";

export interface QuotaEntry {
  action: string;
  /** Pemakaian hari ini — bebas tanpa batas (reset 00.00 WIB). */
  used: number;
  /** Target rutinitas nyaman per orang (bukan batas keras). */
  comfort?: number;
  /** Total aksi ini oleh kedua pemain hari ini (yang dirasakan kucing). */
  totalToday?: number;
}

export interface PlayerStat {
  userId: string;
  name: string | null;
  email: string;
  image: string | null;
  isCurrentUser: boolean;
  catName?: string | null;
  catPurpose?: string | null;
  isMeTimeMode?: boolean;
  meTimeNote?: string | null;
  joinedAt: string;
  lastSeenAt: string;
  totalInteractions: number;
  todayInteractions: number;
  counts: Record<string, number>;
  todayCounts: Record<string, number>;
  quota: QuotaEntry[];
  /** Total hari ini per aksi dari kedua pemain (untuk sensitivitas kucing). */
  todayTotals?: Record<string, number>;
  lastAction: string | null;
  lastInteractionAt: string | null;
  emotionToday?: {
    counts: Record<NoteEmotion, number>;
    total: number;
    dominant: NoteEmotion | null;
    level: string;
    avgScore: number;
  };
}

const ACTION_LABEL: Record<string, { glyph: string; label: string }> = {
  PET: { glyph: "♥", label: "ELUS" },
  FEED: { glyph: "◆", label: "MAKAN" },
  PLAY: { glyph: "★", label: "MAIN" },
  CLEAN: { glyph: "●", label: "MANDI" },
  SLEEP: { glyph: "☾", label: "TIDUR" },
  WAKE: { glyph: "☀", label: "BANGUN" },
  LOVE_NOTE: { glyph: "♡", label: "NOTE" },
};

function relativeTime(iso: string | null, nowMs: number = Date.now()): string {
  if (!iso) return "belum pernah";
  const diffMs = nowMs - new Date(iso).getTime();
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 5) return "baru saja";
  if (seconds < 60) return `${seconds} detik lalu`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "kemarin";
  return `${days} hari lalu`;
}

function MiniSegments({
  used,
  comfort,
}: {
  used: number;
  /** Jumlah segmen = target rutinitas nyaman hari ini. */
  comfort: number;
}) {
  // Semua segmen terisi = target nyaman tercapai. Melewati target tidak
  // diblokir — segmen yang terisi berubah amber sebagai tanda "sudah
  // lewat zona nyaman", angka di kanan tetap menunjukkan jumlah asli.
  const overComfort = used > comfort;
  return (
    <div className="flex gap-[3px] flex-1 min-w-0" aria-hidden>
      {Array.from({ length: comfort }).map((_, i) => (
        <div
          key={i}
          className="h-3 flex-1 border-2 border-[#4A3B47]"
          style={{
            backgroundColor:
              i < used ? (overComfort ? "#F59E0B" : "#FF5C97") : "#FFE4EE",
            boxShadow:
              i < used
                ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)"
                : "inset 2px 2px 0 rgba(232,217,200,0.7)",
          }}
        />
      ))}
    </div>
  );
}

function PlayerCard({
  stat,
  catWho,
  totalAll,
  mood,
  sleeping,
  loveNote,
  onSendNote,
  onSendVoice,
}: {
  stat: PlayerStat;
  catWho: CatWho;
  totalAll: number;
  mood: string;
  sleeping: boolean;
  loveNote?: string | null;
  onSendNote?: (note: string, emotion: NoteEmotion) => Promise<void>;
  onSendVoice?: (blob: Blob, ext: string, emotion: NoteEmotion) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [emotion, setEmotion] = useState<NoteEmotion>("senang");
  const [nowMs, setNowMs] = useState(Date.now());
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [sendingVoice, setSendingVoice] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  // Jam live untuk status ONLINE/OFFLINE + "terakhir terlihat".
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const who: CatWho = catWho;
  const catDisplayName =
    stat.catName?.trim() ||
    (who === "daniel" ? "Kucing Daniel" : who === "sae" ? "Kucing SAE" : stat.email);
  const isOnline = nowMs - new Date(stat.lastSeenAt).getTime() < 45 * 1000;
  const expression = who
    ? expressionForCat(who, {
        mood,
        // Tidur hanya untuk pemain yang menidurkan pet (aksi terakhirnya SLEEP).
        sleeping: sleeping && stat.lastAction === "SLEEP",
        offline: !isOnline,
        action:
          stat.lastInteractionAt &&
          Date.now() - new Date(stat.lastInteractionAt).getTime() < 20_000
            ? (stat.lastAction ?? undefined)
            : undefined,
      })
    : null;

  // Kontribusi HARIAN: kelengkapan rutinitas nyaman hari ini (rata-rata
  // per jenis aksi, dihitung maks sampai batas nyamannya). Satu aksi saja
  // hanya beberapa persen — 100% hanya bila rutin hariannya lengkap seimbang.
  const dailyScore = computeDailyContribution(
    stat.todayCounts ??
      Object.fromEntries(stat.quota.map((q) => [q.action, q.used]))
  );
  const dailySegments = 16;
  const dailyFilled = Math.round(dailyScore * dailySegments);
  const partnerTotal = Math.max(0, totalAll - stat.totalInteractions);

  const send = async () => {
    const trimmed = note.trim();
    if (!trimmed || !onSendNote) return;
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
        stopTracks();
        setRecording(false);
        const type = rec.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size === 0) {
          setVoiceError("Rekaman kosong, coba rekam lagi ya.");
          return;
        }
        if (!onSendVoice) {
          setVoiceError("Pesan suara tidak tersedia.");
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
    <article className="pixel-card p-4 sm:p-5 animate-fade-in-up min-w-0">
      {/* Header pemain */}
      <div className="flex items-center gap-3 mb-4">
        {who ? (
          <ParentPhoto
            who={who}
            className="pixel-img w-12 h-12 sm:w-14 sm:h-14 flex-none border-[3px] border-[#4A3B47] shadow-[3px_3px_0_#4A3B47] object-cover bg-[#FFE4EE]"
          />
        ) : (
          <div
            className="font-pixel bg-[#A183F5] text-white w-12 h-12 sm:w-14 sm:h-14 flex-none border-[3px] border-[#4A3B47] shadow-[3px_3px_0_#4A3B47] flex items-center justify-center text-sm"
            aria-hidden
          >
            ?
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-pixel-body text-xl sm:text-2xl leading-none text-[#4A3B47] truncate">
            {stat.name ?? stat.email}
          </p>
          <p className="font-pixel-body text-lg leading-none text-[#B08CA0] truncate">
            {catDisplayName}
            {expression ? ` · kucingnya: ${CAT_EXPRESSION_LABEL[expression]}` : ""}
            {stat.catPurpose?.trim() ? ` · “${stat.catPurpose.trim()}”` : ""}
          </p>
          <p className="font-pixel-body text-base leading-none mt-1">
            <span className={isOnline ? "text-[#2BB87E]" : "text-[#B08CA0]"}>
              ● {isOnline ? "ONLINE sekarang" : "OFFLINE"}
            </span>
          </p>
          {stat.isMeTimeMode ? (
            <p className="font-pixel-body text-base leading-none mt-1 text-[#8A63EF]">
              ☾ Lagi me-time{stat.meTimeNote ? `: ${stat.meTimeNote}` : ""} ♥
            </p>
          ) : (
            <p className="font-pixel-body text-base leading-none mt-1 text-[#B08CA0]">
              {stat.lastAction
                ? stat.lastAction === "LOVE_NOTE"
                  ? `Lagi ngapain: ngirim catatan cinta · ${relativeTime(stat.lastInteractionAt, nowMs)}`
                  : `Lagi ngapain: ${ACTION_LABEL[stat.lastAction]?.label ?? stat.lastAction} kucingnya · ${relativeTime(stat.lastInteractionAt, nowMs)}`
                : "Belum ngapa-ngapain... pelan-pelan aja ♥"}
            </p>
          )}
        </div>
        <span
          className={`font-pixel text-[8px] px-2 py-1.5 border-2 border-[#4A3B47] flex-none inline-flex items-center gap-1.5 ${
            stat.isCurrentUser ? "bg-[#FF5C97] text-white" : "bg-[#E2F8EE] text-[#14532d]"
          }`}
        >
          <span className={`w-2 h-2 ${isOnline ? "bg-[#2BB87E] animate-pulse" : "bg-[#B8AFA9]"}`} />
          {stat.isCurrentUser ? "KAMU" : "PASANGAN"}
        </span>
      </div>

      {/* Kontribusi harian: bukan share dari total berdua (yang bikin 1 aksi
          pertama langsung 100%), tapi kelengkapan rutinitas hari ini. */}
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-pixel text-[8px] text-[#8A6F80]">KONTRIBUSI HARI INI</span>
        <span className="font-pixel-body text-xl leading-none text-[#4A3B47]">
          {Math.round(dailyScore * 100)}%
        </span>
      </div>
      <div className="flex gap-1 mb-1.5" aria-hidden>
        {Array.from({ length: dailySegments }).map((_, i) => (
          <div
            key={i}
            className="h-3.5 flex-1 border-2 border-[#4A3B47]"
            style={{
              backgroundColor: i < dailyFilled ? (who === "daniel" ? "#B04A3E" : who === "sae" ? "#FF5C97" : "#A183F5") : "#FFE4EE",
              boxShadow:
                i < dailyFilled
                  ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)"
                  : "inset 2px 2px 0 rgba(232,217,200,0.7)",
            }}
          />
        ))}
      </div>
      <p className="font-pixel-body text-base leading-tight text-[#B08CA0] mb-4">
        Dari rutinitas nyaman harian yang seimbang — 1 aksi saja belum bisa
        100% ♥ Total berdua: kamu {stat.totalInteractions}× · pasangan {partnerTotal}×
      </p>

      {/* Aktivitas hari ini per aksi + kuota */}
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <span className="font-pixel text-[8px] text-[#8A6F80]">HARI INI</span>
        <span className="font-pixel-body text-xl leading-none text-[#4A3B47]">
          {stat.todayInteractions} aksi
        </span>
      </div>
      <ul className="space-y-1.5 mb-4">
        {stat.quota.map((q) => {
          const meta = ACTION_LABEL[q.action] ?? { glyph: "◆", label: q.action };
          return (
            <li key={q.action} className="flex items-center gap-2">
              <span className="font-pixel-body text-base sm:text-lg leading-none text-[#8A6F80] w-[68px] sm:w-[86px] flex-none">
                {meta.glyph} {meta.label}
              </span>
              <MiniSegments
                used={q.used}
                comfort={q.comfort ?? DAILY_COMFORT_LIMITS[q.action as PetAction] ?? 1}
              />
              <span className="font-pixel text-[8px] sm:text-[9px] text-[#4A3B47] w-10 sm:w-11 flex-none text-right">
                {q.used}×
              </span>
            </li>
          );
        })}
      </ul>

      {/* Peringatan sensitivitas: total berdua hari ini sudah melewati batas nyaman kucing */}
      {(() => {
        const sensitive = stat.quota.filter((q) => {
          const total = q.totalToday ?? stat.todayTotals?.[q.action] ?? q.used;
          const strainLimit = DAILY_STRAIN_LIMITS[q.action as PetAction];
          return strainLimit !== undefined && total >= strainLimit;
        });
        if (sensitive.length === 0) return null;
        return (
          <p
            role="status"
            className="font-pixel-body text-lg leading-tight text-[#92400E] bg-[#FFF3D6] border-2 border-[#F59E0B] px-2.5 py-2 mb-4"
          >
            ⚠ Kucingnya lagi pengen me-time sebentar hari ini:{" "}
            {sensitive
              .map(
                (q) =>
                  `${ACTION_LABEL[q.action]?.label ?? q.action} (total berdua ${q.totalToday ?? stat.todayTotals?.[q.action] ?? q.used}×)`
              )
              .join(", ")}
            . Kalau dipaksa terus efeknya pelan-pelan menurun — jeda dulu nggak apa-apa ya, kucingnya lagi pengen me-time sebentar ♥
          </p>
        );
      })()}

      {/* Level emosi hari ini */}
      <div className="mb-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-pixel text-[8px] text-[#8A6F80]">EMOSI HARI INI</span>
          <span className="font-pixel-body text-lg leading-none text-[#4A3B47]">
            Level: {stat.emotionToday?.level ?? "BELUM ADA"}
          </span>
        </div>
        {(stat.emotionToday?.total ?? 0) > 0 ? (
          <>
            <div className="grid grid-cols-4 gap-1.5 my-2">
              {NOTE_EMOTIONS.map((e) => {
                const meta = EMOTION_META[e];
                const count = stat.emotionToday?.counts?.[e] ?? emptyEmotionCounts()[e];
                return (
                  <div
                    key={e}
                    className="border-2 p-1.5 text-center"
                    style={{ borderColor: meta.color, backgroundColor: `${meta.color}1F` }}
                  >
                    <p className="font-pixel-body text-xl leading-none" style={{ color: meta.color }}>
                      {meta.glyph} {count}
                    </p>
                    <p className="font-pixel text-[7px] text-[#8A6F80] mt-1 hidden sm:block">
                      {meta.label.toUpperCase()}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="font-pixel-body text-lg leading-none text-[#8A6F80]">
              Dominan:{" "}
              {stat.emotionToday?.dominant ? (
                <span style={{ color: EMOTION_META[stat.emotionToday.dominant].color }}>
                  {EMOTION_META[stat.emotionToday.dominant].glyph}{" "}
                  {EMOTION_META[stat.emotionToday.dominant].label}
                </span>
              ) : (
                "-"
              )}{" "}
              · Skor {stat.emotionToday && stat.emotionToday.avgScore > 0 ? "+" : ""}
              {(stat.emotionToday?.avgScore ?? 0).toFixed(1)}
            </p>
          </>
        ) : (
          <p className="font-pixel-body text-lg text-[#B08CA0] leading-tight mt-1.5">
            Belum ada catatan hari ini — kirim pelan-pelan aja kalau sempat ya ♥
          </p>
        )}
      </div>

      <p className="font-pixel-body text-lg leading-tight text-[#8A6F80]">
        Terakhir interaksi:{" "}
        <span className="text-[#4A3B47]">
          {stat.lastAction
            ? `${ACTION_LABEL[stat.lastAction]?.label ?? stat.lastAction} · ${relativeTime(stat.lastInteractionAt)}`
            : "belum pernah"}
        </span>
        <br />
        Terakhir aktif:{" "}
        <span className="text-[#4A3B47]">
          {relativeTime(stat.lastSeenAt, nowMs)} ·{" "}
          {new Date(stat.lastSeenAt).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </span>
      </p>

      {/* Love note: hanya di kartu pasangan */}
      {!stat.isCurrentUser && onSendNote && (
        <div className="pt-3 mt-1 border-t-[3px] border-dashed border-[#FFC9DE]">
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
              const bank = who === "sae" ? DANIEL_TO_SAE_LINES : SAE_TO_DANIEL_LINES;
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
                ■ STOP & KIRIM ({recSeconds}s / 30s)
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
      )}
    </article>
  );
}

export default function PlayerProgress({
  playerStats,
  mood,
  sleeping,
  loveNote,
  onSendNote,
  onSendVoice,
  quotaResetAt,
}: {
  playerStats: PlayerStat[];
  mood: string;
  sleeping: boolean;
  loveNote: string | null;
  onSendNote: (note: string, emotion: NoteEmotion) => Promise<void>;
  onSendVoice?: (blob: Blob, ext: string, emotion: NoteEmotion) => Promise<void>;
  quotaResetAt?: string | null;
}) {
  const totalAll = playerStats.reduce((acc, s) => acc + s.totalInteractions, 0);
  const ordered = [...playerStats].sort((a, b) =>
    a.isCurrentUser === b.isCurrentUser ? 0 : a.isCurrentUser ? -1 : 1
  );

  return (
    <section aria-label="Progress SAE dan Daniel">
      <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-end sm:justify-between mb-3 px-1">
        <h3 className="font-pixel text-[11px] sm:text-xs text-[#D94F7C] leading-relaxed">
          ★ PROGRESS BERDUA ★
        </h3>
        {quotaResetAt && (
          <span className="font-pixel-body text-lg text-[#B08CA0] leading-none">
            Hitungan hari ini reset{" "}
            {new Date(quotaResetAt).toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            WIB
          </span>
        )}
      </div>

      {ordered.length === 0 ? (
        <div className="pixel-card p-5 font-pixel-body text-xl text-[#8A6F80]">
          Memuat progress kalian... ♥
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5 items-start">
          {ordered.map((stat) => (
            <PlayerCard
              key={stat.userId}
              stat={stat}
              catWho={
                catWhoFromUser(stat) ??
                (playerStats[0]?.userId === stat.userId ? "daniel" : "sae")
              }
              totalAll={totalAll}
              mood={mood}
              sleeping={sleeping}
              loveNote={loveNote}
              onSendNote={onSendNote}
              onSendVoice={onSendVoice}
            />
          ))}
        </div>
      )}
    </section>
  );
}
