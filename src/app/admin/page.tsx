import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { evaluateEmotionSync, getEmotionReport, isAdminEmail } from "@/lib/emotionReport";
import { listMusicTracks, listPlaylists } from "@/lib/music";
import MusicLibrary from "@/components/admin/MusicLibrary";
import MonthPicker from "@/components/admin/MonthPicker";
import { catPhotoSrc, type CatWho } from "@/lib/catSprites";
import {
  EMOTION_META,
  NOTE_EMOTIONS,
  spriteForEmotion,
  type NoteEmotion,
} from "@/lib/emotions";
import CatSprite from "@/components/cats/CatSprite";
import AdminResetPanel from "@/components/admin/AdminResetPanel";
import AdminShell from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

const USER_COLOR: Record<CatWho, string> = {
  sae: "#FF5C97",
  daniel: "#B04A3E",
};

function fmtScore(v: number): string {
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/auth/signin");
  }

  if (!isAdminEmail(session.user.email)) {
    return (
      <div className="pixel-bg min-h-screen flex items-center justify-center px-4 py-12">
        <div className="pixel-panel p-8 max-w-md w-full text-center animate-fade-in-up">
          <p className="font-pixel text-[#F43F5E] text-sm leading-relaxed mb-3">✕ AKSES DITOLAK</p>
          <p className="font-pixel-body text-2xl text-[#8A6F80] leading-tight mb-6">
            Halaman admin hanya untuk Daniel & SAE. Akunmu ({session.user.email}) tidak
            memiliki akses ke rekap emosi.
          </p>
          <Link href="/" className="pixel-btn font-pixel inline-block bg-[#FF5C97] text-white text-[10px] px-5 py-3.5 leading-relaxed">
            ← KEMBALI KE PANGGUNG
          </Link>
        </div>
      </div>
    );
  }

  const sp = await searchParams;
  const report = await getEmotionReport(sp.month);
  const users: CatWho[] = ["sae", "daniel"];
  // Evaluasi bulanan: kata-kata berdasarkan sinkronisasi emosi berdua.
  const evaluation = evaluateEmotionSync(report);
  const musicTracks = await listMusicTracks();
  const musicPlaylists = await listPlaylists();
  const syncSegments = 16;
  const syncFilled =
    evaluation.syncScore === null
      ? 0
      : Math.round((evaluation.syncScore / 100) * syncSegments);

  // --- Grafik harian: skor rata-rata emosi per hari, dua anak berdampingan ---
  const W = 760;
  const H = 280;
  const plotX = 52;
  const plotW = W - plotX - 16;
  const plotTop = 24;
  const plotBottom = 216;
  const plotH = plotBottom - plotTop;
  const yForScore = (v: number) => plotBottom - ((v + 2) / 4) * plotH;
  const slot = plotW / report.daysInMonth;
  const barW = Math.max(3, slot * 0.3);

  const maxCount = Math.max(
    1,
    ...NOTE_EMOTIONS.flatMap((e) => users.map((u) => report.perUser[u].summary.counts[e]))
  );
  const countTop = 20;
  const countBottom = 186;
  const countH = countBottom - countTop;

  return (
    <div className="pixel-bg min-h-screen px-4 py-10 pb-16">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center animate-fade-in-up">
          <h1 className="font-pixel pixel-title-shadow text-[#FF5C97] text-lg sm:text-3xl leading-[1.7]">
            ADMIN — REKAP EMOSI
          </h1>
          <p className="font-pixel-body text-[#8A6F80] text-2xl leading-none mt-2">
            Tingkat emosi bulanan Daniel & SAE ★ {report.monthLabel}
          </p>
          <p className="font-pixel-body text-xl text-[#B08CA0] leading-tight mt-1">
            Login sebagai: {session.user.name ?? session.user.email} ({session.user.email})
          </p>
          <div className="mt-3">
            <Link
              href="/"
              className="pixel-btn font-pixel inline-block bg-white text-[#8A6F80] text-[9px] px-4 py-2.5 leading-relaxed"
            >
              ← KEMBALI KE PANGGUNG
            </Link>
          </div>
        </div>

        <AdminShell
          rekap={
            <>
        {/* Kontrol: pilih bulan (SPA, tidak reload) + download PDF */}
        <div className="pixel-card p-4 flex flex-wrap items-end gap-3 animate-fade-in-up">
          <MonthPicker defaultValue={report.monthKey} />
          <a
            href={`/api/admin/emotion-report?month=${report.monthKey}`}
            className="pixel-btn font-pixel bg-[#FF5C97] text-white text-[10px] px-4 py-3 leading-relaxed"
          >
            ↓ DOWNLOAD PDF
          </a>
        </div>

        {/* Ringkasan dua anak */}
        <div className="grid md:grid-cols-2 gap-5 items-start">
          {users.map((who) => {
            const u = report.perUser[who];
            const s = u.summary;
            const dominant = s.dominant ? EMOTION_META[s.dominant] : null;
            return (
              <article key={who} className="pixel-card p-5 animate-fade-in-up">
                <div className="flex items-center gap-3 mb-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={catPhotoSrc(who)}
                    alt={`Foto ${u.name}`}
                    className="pixel-img w-16 h-16 flex-none border-[3px] border-[#4A3B47] shadow-[3px_3px_0_#4A3B47] object-cover bg-[#FFE4EE]"
                  />
                  <div className="min-w-0">
                    <p className="font-pixel-body text-3xl leading-none text-[#4A3B47] truncate">
                      {u.name}
                    </p>
                    <p className="font-pixel-body text-lg leading-none text-[#B08CA0] truncate">
                      {u.email} · kucing {who === "sae" ? "SAE" : "Daniel"}
                    </p>
                  </div>
                  <span
                    className="font-pixel text-white text-[8px] px-2 py-1.5 border-2 border-[#4A3B47] flex-none"
                    style={{ backgroundColor: USER_COLOR[who] }}
                  >
                    {s.total} CATATAN
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 mb-3">
                  {NOTE_EMOTIONS.map((e: NoteEmotion) => {
                    const meta = EMOTION_META[e];
                    return (
                      <div
                        key={e}
                        className="border-2 p-2 text-center"
                        style={{ borderColor: meta.color, backgroundColor: `${meta.color}1F` }}
                      >
                        <p className="font-pixel-body text-2xl leading-none" style={{ color: meta.color }}>
                          {meta.glyph} {s.counts[e]}
                        </p>
                        <p className="font-pixel text-[7px] text-[#8A6F80] mt-1">{meta.label.toUpperCase()}</p>
                      </div>
                    );
                  })}
                </div>

                <p className="font-pixel-body text-xl leading-tight text-[#8A6F80]">
                  Level bulan ini: <span className="text-[#4A3B47]">{s.level}</span> · Skor
                  rata-rata: <span className="text-[#4A3B47]">{fmtScore(s.avgScore)}</span>
                  {dominant ? (
                    <>
                      {" "}· Dominan:{" "}
                      <span style={{ color: dominant.color }}>
                        {dominant.glyph} {dominant.label}
                      </span>
                    </>
                  ) : (
                    " · Belum ada catatan emosi bulan ini"
                  )}
                </p>
              </article>
            );
          })}
        </div>

        {/* Evaluasi sinkronisasi emosi bulanan */}
        <section className="pixel-card p-5 animate-fade-in-up" aria-label="Evaluasi sinkronisasi emosi">
          <h2 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-2">
            ★ EVALUASI SINKRONISASI — {report.monthLabel.toUpperCase()} ★
          </h2>
          <p className="font-pixel-body text-3xl leading-tight text-[#4A3B47] mb-3">
            {evaluation.headline}
          </p>
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <span className="font-pixel text-[8px] text-[#8A6F80]">SKOR SINKRON</span>
            <span className="font-pixel-body text-xl leading-none text-[#4A3B47]">
              {evaluation.syncScore === null ? "BELUM DINILAI" : `${evaluation.syncScore}/100`}
            </span>
          </div>
          <div className="flex gap-1 mb-3" aria-hidden>
            {Array.from({ length: syncSegments }).map((_, i) => (
              <div
                key={i}
                className="h-3.5 flex-1 border-2 border-[#4A3B47]"
                style={{
                  backgroundColor: i < syncFilled ? "#FF5C97" : "#FFE4EE",
                  boxShadow:
                    i < syncFilled
                      ? "inset -2px -2px 0 rgba(0,0,0,0.18), inset 2px 2px 0 rgba(255,255,255,0.35)"
                      : "inset 2px 2px 0 rgba(232,217,200,0.7)",
                }}
              />
            ))}
          </div>
          <p className="font-pixel-body text-lg leading-tight text-[#8A6F80] mb-3">
            Hari sama-sama aktif: {evaluation.commonDays} · Seirama: {evaluation.alignedDays} ·
            Berlawanan: {evaluation.oppositeDays} · Total catatan: {evaluation.totalNotes}
          </p>
          <div className="space-y-2.5">
            {evaluation.paragraphs.map((p, i) => (
              <p key={i} className="font-pixel-body text-xl leading-tight text-[#4A3B47]">
                {p}
              </p>
            ))}
          </div>
        </section>

        {/* Chart harian */}
        <section className="pixel-card p-5 animate-fade-in-up" aria-label="Grafik emosi harian">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed">
              ★ CHART EMOSI HARIAN — {report.monthLabel.toUpperCase()} ★
            </h2>
            <div className="flex gap-4 font-pixel-body text-lg text-[#8A6F80] leading-none">
              <span>
                <span className="inline-block w-3 h-3 border border-[#4A3B47] align-middle mr-1" style={{ backgroundColor: USER_COLOR.sae }} />
                SAE
              </span>
              <span>
                <span className="inline-block w-3 h-3 border border-[#4A3B47] align-middle mr-1" style={{ backgroundColor: USER_COLOR.daniel }} />
                DANIEL
              </span>
            </div>
          </div>
          <p className="font-pixel-body text-lg text-[#B08CA0] leading-tight mb-2">
            Tinggi bar = skor emosi rata-rata hari itu (senang +2 · malu +1 · sedih −1 · capek −2).
            Garis tengah = netral (0).
          </p>
          <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto min-w-[560px]" role="img" aria-label="Grafik emosi harian SAE dan Daniel">
            {[-2, -1, 0, 1, 2].map((v) => (
              <g key={v}>
                <line
                  x1={plotX}
                  x2={plotX + plotW}
                  y1={yForScore(v)}
                  y2={yForScore(v)}
                  stroke={v === 0 ? "#4A3B47" : "#FFC9DE"}
                  strokeWidth={v === 0 ? 2 : 1}
                  strokeDasharray={v === 0 ? undefined : "4 4"}
                />
                <text x={plotX - 8} y={yForScore(v) + 4} textAnchor="end" fontSize="11" fill="#8A6F80">
                  {v > 0 ? `+${v}` : v}
                </text>
              </g>
            ))}
            {report.daily.map((d, i) => {
              const xBase = plotX + i * slot;
              return (
                <g key={d.day}>
                  {(["sae", "daniel"] as CatWho[]).map((who, idx) => {
                    const point = d[who];
                    const x = xBase + slot * 0.08 + idx * (barW + slot * 0.06);
                    if (point.avgScore === null) {
                      return (
                        <rect key={who} x={x} y={yForScore(0) - 1} width={barW} height={3} fill="#D8CFC8" stroke="#4A3B47" strokeWidth="0.7" />
                      );
                    }
                    const yTop = yForScore(point.avgScore);
                    return (
                      <rect
                        key={who}
                        x={x}
                        y={yTop}
                        width={barW}
                        height={Math.max(2, plotBottom - yTop)}
                        fill={USER_COLOR[who]}
                        stroke="#4A3B47"
                        strokeWidth="1"
                      />
                    );
                  })}
                  <text x={xBase + slot / 2} y={plotBottom + 18} textAnchor="middle" fontSize="10" fill="#8A6F80">
                    {d.day}
                  </text>
                </g>
              );
            })}
          </svg>
          </div>
        </section>

        {/* Chart jumlah per emosi */}
        <section className="pixel-card p-5 animate-fade-in-up" aria-label="Grafik jumlah emosi">
          <h2 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-3">
            ★ TOTAL EMOSI BULAN INI ★
          </h2>
          <div className="overflow-x-auto">
          <svg viewBox="0 0 760 240" className="w-full h-auto min-w-[560px]" role="img" aria-label="Total catatan per emosi">
            {NOTE_EMOTIONS.map((e, gi) => {
              const meta = EMOTION_META[e];
              const groupW = 655 / 4;
              const gx = 52 + gi * groupW;
              const bw = Math.max(14, groupW * 0.22);
              return (
                <g key={e}>
                  {users.map((who, idx) => {
                    const count = report.perUser[who].summary.counts[e];
                    const h = (count / maxCount) * countH;
                    const x = gx + groupW * 0.18 + idx * (bw + 8);
                    return (
                      <g key={who}>
                        <rect x={x} y={countBottom - h} width={bw} height={Math.max(count > 0 ? 3 : 0, h)} fill={USER_COLOR[who]} stroke="#4A3B47" strokeWidth="1" />
                        <text x={x + bw / 2} y={countBottom - h - 6} textAnchor="middle" fontSize="12" fill="#4A3B47">
                          {count}
                        </text>
                      </g>
                    );
                  })}
                  <text x={gx + groupW / 2} y={countBottom + 20} textAnchor="middle" fontSize="13" fill={meta.color}>
                    {meta.glyph} {meta.label}
                  </text>
                </g>
              );
            })}
            <line x1={52} x2={707} y1={countBottom} y2={countBottom} stroke="#4A3B47" strokeWidth="2" />
          </svg>
          </div>
        </section>

        <p className="font-pixel-body text-center text-lg text-[#B08CA0] leading-tight">
          ★ Rekap diambil dari semua love-note beremosi bulan {report.monthLabel} (zona WIB) ★
        </p>            </>
          }
          musik={
            <>
        {/* Database lagu backsound panggung */}
        <MusicLibrary initialTracks={musicTracks} initialPlaylists={musicPlaylists} />

            </>
          }
          chat={
            <>
        {/* Transkrip chat bulan ini */}
        <section className="pixel-card p-5 animate-fade-in-up" aria-label="Riwayat chat">
          <h2 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-1">
            ★ RIWAYAT CHAT — {report.monthLabel.toUpperCase()} ★
          </h2>
          <p className="font-pixel-body text-lg text-[#B08CA0] leading-tight mb-4">
            Seluruh percakapan beremosi yang tersimpan bulan ini ({report.messages.length} pesan).
            Warna bubble & ekspresi mini mengikuti emosi pengirim.
          </p>
          {report.messages.length === 0 ? (
            <p className="font-pixel-body text-xl text-[#B08CA0]">
              Belum ada pesan bulan ini — kirim catatan cinta beremosi pertama dari panggung ♥
            </p>
          ) : (
            <div className="max-h-96 overflow-y-auto space-y-3 pr-1">
              {report.messages.map((m, i) => {
                const meta = EMOTION_META[m.emotion];
                const mine = m.who === "daniel";
                const time = new Date(m.createdAt).toLocaleString("id-ID", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                });
                return (
                  <div key={i} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                    <div className="w-11 flex-none">
                      <CatSprite
                        frameless
                        flip={m.who === "sae"}
                        who={m.who}
                        expression={spriteForEmotion(m.who, m.emotion)}
                      />
                    </div>
                    <div
                      className="max-w-[78%] border-[3px] px-3 py-2 shadow-[3px_3px_0_#4A3B47]"
                      style={{ borderColor: meta.color, backgroundColor: meta.bg }}
                    >
                      {m.audioUrl ? (
                        // eslint-disable-next-line jsx-a11y/media-has-caption
                        <audio controls preload="metadata" src={m.audioUrl} className="block w-64 max-w-full" />
                      ) : (
                        <p className="font-pixel-body text-[21px] leading-[1.05] text-[#4A3B47] break-words">
                          {m.text}
                        </p>
                      )}
                      <p className="font-pixel-body text-base leading-none text-[#8A6F80] mt-1">
                        {report.perUser[m.who].name} · {time} ·{" "}
                        <span style={{ color: meta.color }}>
                          {meta.glyph} {meta.label}
                        </span>
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

            </>
          }
          lainnya={
            <>
        {/* Reset progres (admin saja, terkonfirmasi di server) */}
        <AdminResetPanel />

            </>
          }
        />

      </div>
    </div>
  );
}
