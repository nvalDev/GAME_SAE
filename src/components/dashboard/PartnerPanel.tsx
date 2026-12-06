"use client";

import { useState } from "react";
import CatSprite from "@/components/cats/CatSprite";
import { catWhoFromUser, expressionForCat } from "@/lib/catSprites";

export interface PartnerInfo {
  id: string;
  userId: string;
  joinedAt: Date;
  lastSeenAt: Date;
  user: { id: string; name: string | null; email: string; image?: string | null };
}

export interface ActivityLog {
  id: string;
  action: string;
  emotion?: string | null;
  audioUrl?: string | null;
  createdAt: Date;
  user: { id: string; name: string | null };
}

const ACTION_META: Record<string, { glyph: string; text: (actor: string, petName: string) => string }> = {
  PET: { glyph: "♥", text: (actor) => `${actor} baru saja mengelus kucingnya ♥` },
  FEED: { glyph: "◆", text: (actor) => `${actor} baru saja memberi makan kucingnya ♥` },
  PLAY: { glyph: "★", text: (actor) => `${actor} baru saja bermain bareng kucingnya ♥` },
  CLEAN: { glyph: "●", text: (actor) => `${actor} baru saja memandikan kucingnya ♥` },
  SLEEP: { glyph: "☾", text: (actor) => `${actor} baru saja menidurkan kucingnya ♥` },
  WAKE: { glyph: "☀", text: (actor) => `${actor} baru saja menghangatkan kucingnya ♥` },
  LOVE_NOTE: { glyph: "♥", text: (actor) => `${actor} mengirim catatan cinta` },
  TITIP_SNACK: { glyph: "◆", text: (actor) => `${actor} menitipkan snack buat kucing pasangan ♥` },
  SELIMUTIN: { glyph: "☾", text: (actor) => `${actor} menyelimuti kucing pasangan dengan lembut ♥` },
  HEADPAT_JARAK_JAUH: { glyph: "♥", text: (actor) => `${actor} mengirim headpat jarak jauh ♥` },
  KIRIM_LAGU: { glyph: "♪", text: (actor) => `${actor} menempelkan stiker lagu di ruangan ♪` },
  PARALLEL_PLAY: { glyph: "♥", text: () => `Keduanya lagi parallel play... menemani dari jauh ♥` },
  TIME_CAPSULE: { glyph: "♥", text: (actor) => `${actor} menyimpan botol pesan berjangka ♥` },
};

export function formatActivity(action: string, actorName: string | null, petName: string): string {
  const meta = ACTION_META[action] ?? ACTION_META.PET;
  return meta.text(actorName ?? "Seseorang", petName);
}

export default function PartnerPanel({
  partner,
  loveNote,
  onSendNote,
  mood,
  sleeping = false,
}: {
  partner: PartnerInfo | null;
  loveNote: string | null;
  onSendNote: (note: string) => Promise<void>;
  /** Kondisi pet saat ini — dipakai untuk menentukan ekspresi kucing pasangan */
  mood?: string;
  sleeping?: boolean;
}) {
  const [note, setNote] = useState("");

  const isOnline = partner
    ? Date.now() - new Date(partner.lastSeenAt).getTime() < 45 * 1000
    : false;

  const partnerCatWho = catWhoFromUser(partner?.user);
  // Kucing pasangan mengikuti kondisi: offline/tidur -> tidur, lapar -> lapar,
  // sedih/lelah/kotor -> blush, selain itu senang.
  const partnerExpression = partnerCatWho
    ? expressionForCat(partnerCatWho, { mood, sleeping, offline: !isOnline })
    : null;

  const send = async () => {
    const trimmed = note.trim();
    if (!trimmed) return;
    await onSendNote(trimmed);
    setNote("");
  };

  return (
    <div className="pixel-card p-5 animate-fade-in-up">
      <h3 className="font-pixel text-[11px] sm:text-xs text-[#D94F7C] mb-4 leading-relaxed">
        ♥ PASANGANMU
      </h3>
      {partner ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {partnerCatWho && partnerExpression ? (
                <div className="w-16 h-16 flex-none">
                  <CatSprite who={partnerCatWho} expression={partnerExpression} />
                </div>
              ) : partner.user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={partner.user.image}
                  alt={partner.user.name ?? "Partner"}
                  className="pixel-img w-16 h-16 object-cover border-[3px] border-[#4A3B47] bg-[#FFE4EE] flex-none"
                />
              ) : (
                <span className="font-pixel-body text-3xl flex-none">♥</span>
              )}
              <div className="min-w-0">
                <span className="font-pixel-body block text-2xl leading-none text-[#4A3B47] truncate">
                  {partner.user.name ?? "My Love"}
                </span>
                {partnerCatWho && (
                  <span className="font-pixel-body block text-lg leading-none text-[#B08CA0]">
                    kucingnya {" "}
                    {partnerExpression === "tidur"
                      ? "sedang tidur ☾"
                      : partnerExpression === "lapar"
                        ? "sedang lapar ◆"
                        : partnerExpression === "blush"
                          ? "lagi blush..."
                          : "lagi senang ★"}
                  </span>
                )}
              </div>
            </div>
            <span
              className={`font-pixel inline-flex items-center gap-1.5 text-[8px] px-2 py-1.5 border-2 border-[#4A3B47] flex-none ${
                isOnline ? "bg-[#8FE3BB] text-[#14532d]" : "bg-[#E5E0DA] text-[#8A6F80]"
              }`}
            >
              <span
                className={`w-2 h-2 ${
                  isOnline ? "bg-[#2BB87E] animate-pulse" : "bg-[#B8AFA9]"
                }`}
              />
              {isOnline ? "ONLINE" : "OFFLINE"}
            </span>
          </div>
          <div className="font-pixel-body text-lg text-[#8A6F80] leading-none">
            Terakhir aktif:{" "}
            {new Date(partner.lastSeenAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
          </div>

          <div className="pt-3 border-t-[3px] border-dashed border-[#FFC9DE]">
            <label className="font-pixel block text-[9px] text-[#8A6F80] mb-2">
              ♥ CATATAN CINTA
            </label>
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
                className="pixel-input font-pixel-body flex-1 min-w-0 px-3 py-2 text-xl leading-none"
                placeholder="Kirim cinta... e.g. 'Selamat makan sayang!'"
                maxLength={80}
              />
              <button
                onClick={send}
                className="pixel-btn bg-[#FF5C97] text-white font-pixel text-[9px] px-3 flex-none"
              >
                KIRIM
              </button>
            </div>
            {loveNote && (
              <div className="pixel-error mt-3 px-3 py-2.5 font-pixel-body text-xl leading-tight !border-[#FF7BAB] !bg-[#FFF0F6] !text-[#D94F7C] !shadow-[4px_4px_0_#FF7BAB]">
                ♥ {loveNote}
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="font-pixel-body text-xl text-[#8A6F80]">
          Menunggu pasangan untuk join... ★
        </p>
      )}
    </div>
  );
}
