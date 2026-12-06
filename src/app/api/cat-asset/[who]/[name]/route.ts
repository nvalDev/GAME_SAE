import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { CatExpression, CatWho } from "@/lib/catSprites";

const EXPRESSIONS: CatExpression[] = ["senang", "blush", "lapar", "tidur", "sedih", "malu"];

/**
 * Sajikan aset kucing: hasil upload kustomisasi dari DB (BYTEA) bila ada,
 * selain itu redirect ke file bawaan di public/assets (sprite default &
 * foto lama) — redirect dipilih supaya tetap bekerja di Vercel/serverless
 * yang tidak menyediakan filesystem `public/` untuk fungsi.
 * Publik seperti file statis aslinya.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ who: string; name: string }> }
) {
  const { who, name } = await params;
  if (who !== "daniel" && who !== "sae") {
    return NextResponse.json({ error: "Siapa tidak valid." }, { status: 400 });
  }
  const isPhoto = name === "photo";
  if (!isPhoto && !(EXPRESSIONS as string[]).includes(name)) {
    return NextResponse.json({ error: "Nama aset tidak valid." }, { status: 400 });
  }

  // Kucing SAE tidak punya sprite "malu" terpisah — versi malunya adalah
  // "blush" (lihat spriteForEmotion). Normalisasi supaya fallback & custom
  // selalu menunjuk ke aset yang benar.
  const effName = who === "sae" && name === "malu" ? "blush" : name;

  const custom = await prisma.catCustomAsset.findFirst({
    where: {
      who: who as CatWho,
      kind: isPhoto ? "photo" : "sprite",
      emotion: isPhoto ? "" : effName,
    },
    select: { data: true },
  });
  if (custom) {
    return new NextResponse(new Uint8Array(custom.data), {
      headers: {
        "Content-Type": isPhoto ? "image/jpeg" : "image/png",
        "Cache-Control": "public, max-age=60",
      },
    });
  }

  const staticPath = isPhoto
    ? `/assets/photos/${who}.jpg`
    : `/assets/cats/${who}-${effName}.png`;
  const res = NextResponse.redirect(new URL(staticPath, req.url), 307);
  res.headers.set("Cache-Control", "public, max-age=60");
  return res;
}
