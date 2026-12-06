import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { evaluateEmotionSync, getEmotionReport, isAdminEmail } from "@/lib/emotionReport";
import { EMOTION_META, NOTE_EMOTIONS } from "@/lib/emotions";

/**
 * Download rekap emosi bulanan sebagai PDF (A4, 2 halaman:
 * chart di halaman 1, evaluasi sinkronisasi + detail harian di halaman 2).
 * Digenerate langsung sebagai PDF murni (font bawaan Helvetica),
 * tanpa library tambahan. Akses: hanya Daniel & SAE.
 */

function esc(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function fmtScore(v: number): string {
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
}

function buildPdf(report: Awaited<ReturnType<typeof getEmotionReport>>): Buffer {
  const c: string[] = [];
  const text = (str: string, x: number, y: number, size: number, bold = false) => {
    c.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${x} ${y} Td (${esc(str)}) Tj ET`);
  };
  const rect = (
    x: number, y: number, w: number, h: number,
    r: number, g: number, b: number, stroke = true
  ) => {
    c.push(`${r} ${g} ${b} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    if (stroke) {
      c.push(`0.29 0.23 0.28 RG 1 w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
    }
  };
  const line = (x1: number, y1: number, x2: number, y2: number, width = 1, dash = false) => {
    c.push(
      `0.29 0.23 0.28 RG ${width} w ${dash ? "[4 4] 0 d" : "[] 0 d"} ${x1} ${y1} m ${x2} ${y2} l S`
    );
  };

  // Kepala laporan
  text("EMENG COUPLE CARE - EMOTION REPORT", 48, 796, 22, true);
  text(`Monthly emotion recap - ${report.monthLabel} (month: ${report.monthKey})`, 48, 772, 12);
  line(48, 760, 547, 760, 2);

  let y = 736;
  for (const who of ["daniel", "sae"] as const) {
    const u = report.perUser[who];
    const s = u.summary;
    const dominant = s.dominant ? EMOTION_META[s.dominant].label : "-";
    text(`${u.name.toUpperCase()} (${u.email})`, 48, y, 14, true);
    y -= 18;
    text(
      `Total notes: ${s.total}   Level: ${s.level}   Avg score: ${fmtScore(s.avgScore)}   Dominant: ${dominant}`,
      48, y, 11
    );
    y -= 16;
    const countsLine = NOTE_EMOTIONS.map(
      (e) => `${EMOTION_META[e].label}: ${s.counts[e]}`
    ).join("   ");
    text(countsLine, 48, y, 11);
    y -= 26;
  }

  // Chart harian (skor -2..2)
  const chartX = 48;
  const chartW = 499;
  const chartBottom = 430;
  const chartTop = 580;
  const chartH = chartTop - chartBottom;
  const yForScore = (v: number) => chartBottom + ((v + 2) / 4) * chartH;

  text("DAILY EMOTION CHART (avg score -2..2)", 48, chartTop + 38, 13, true);
  text("Pink = SAE    Brown = DANIEL    Middle line = 0 (neutral)", 48, chartTop + 22, 10);

  // grid
  for (const v of [-2, -1, 0, 1, 2]) {
    line(chartX, yForScore(v), chartX + chartW, yForScore(v), v === 0 ? 1.6 : 0.8, v !== 0);
    text(v > 0 ? `+${v}` : `${v}`, chartX - 22, yForScore(v) - 3, 9);
  }
  line(chartX, chartBottom, chartX, chartTop, 1.4);
  line(chartX + chartW, chartBottom, chartX + chartW, chartTop, 1.4);

  const slot = chartW / report.daysInMonth;
  const barW = Math.max(2.5, slot * 0.3);
  report.daily.forEach((d, i) => {
    const xBase = chartX + i * slot;
    const entries: { who: "sae" | "daniel"; color: [number, number, number] }[] = [
      { who: "sae", color: [1, 0.36, 0.59] },
      { who: "daniel", color: [0.69, 0.29, 0.24] },
    ];
    entries.forEach(({ who, color }, idx) => {
      const point = d[who];
      const x = xBase + slot * 0.08 + idx * (barW + slot * 0.06);
      if (point.avgScore === null) {
        rect(x, yForScore(0) - 1, barW, 2, 0.85, 0.81, 0.78, false);
      } else {
        const yTop = yForScore(point.avgScore);
        rect(x, chartBottom, barW, Math.max(2, yTop - chartBottom), color[0], color[1], color[2]);
      }
    });
  });
  text(`Day 1-${report.daysInMonth} (left to right)`, chartX, chartBottom - 16, 9);

  text("Evaluasi sinkronisasi emosi & detail harian ada di halaman berikutnya.", 48, 36, 9);

  // ---- Halaman 2: evaluasi sinkronisasi emosi + detail harian ----
  const ev = evaluateEmotionSync(report);
  const c2: string[] = [];
  const text2 = (str: string, x: number, y: number, size: number, bold = false) => {
    c2.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${x} ${y} Td (${esc(str)}) Tj ET`);
  };
  const wrap2 = (str: string, maxChars: number): string[] => {
    const words = str.split(" ");
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > maxChars) {
        if (line) lines.push(line);
        line = w;
      } else {
        line = (line + " " + w).trim();
      }
    }
    if (line) lines.push(line);
    return lines;
  };

  text2(`EVALUASI SINKRONISASI EMOSI - ${report.monthLabel.toUpperCase()}`, 48, 796, 16, true);
  c2.push("2 w 0.29 0.23 0.28 RG 48 784 m 547 784 l S");
  let y2 = 762;
  text2(ev.headline, 48, y2, 13, true);
  y2 -= 20;
  text2(
    ev.syncScore === null
      ? "Skor sinkron: belum dinilai (data terlalu sedikit)"
      : `Skor sinkron: ${ev.syncScore}/100`,
    48, y2, 11
  );
  y2 -= 16;
  text2(
    `Hari sama-sama aktif: ${ev.commonDays}   Seirama: ${ev.alignedDays}   Berlawanan: ${ev.oppositeDays}   Total catatan: ${ev.totalNotes}`,
    48, y2, 10
  );
  y2 -= 26;
  for (const p of ev.paragraphs) {
    for (const ln of wrap2(p, 92)) {
      text2(ln, 48, y2, 10.5);
      y2 -= 14;
    }
    y2 -= 8;
  }

  y2 -= 6;
  text2("DAILY DETAIL", 48, y2, 12, true);
  y2 -= 18;
  for (const d of report.daily) {
    const saeTxt = d.sae.avgScore === null ? " - " : fmtScore(d.sae.avgScore);
    const danTxt = d.daniel.avgScore === null ? " - " : fmtScore(d.daniel.avgScore);
    text2(
      `Day ${String(d.day).padStart(2, "0")}:  SAE ${saeTxt} (${d.sae.total})    DANIEL ${danTxt} (${d.daniel.total})`,
      48, y2, 9
    );
    y2 -= 11;
    if (y2 < 54) break;
  }
  text2(
    `Generated ${new Date().toISOString().slice(0, 10)} - scores: Senang +2, Malu +1, Sedih -1, Capek -2`,
    48, 36, 8
  );

  const stream = c.join("\n");
  const stream2 = c2.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 7 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 8 0 R >>",
    `<< /Length ${stream2.length} >>\nstream\n${stream2}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
  }
  if (!isAdminEmail(session.user.email)) {
    return NextResponse.json({ error: "Akses admin ditolak." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const report = await getEmotionReport(searchParams.get("month"));
  const pdf = buildPdf(report);

  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="emosi-${report.monthKey}.pdf"`,
      "Content-Length": String(pdf.length),
    },
  });
}
