import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { BG_THEMES, COLLAR_COLORS, FUR_COLORS, PATTERNS } from "@/lib/constants";

const COLLAR_VALUES = new Set(COLLAR_COLORS.map((c) => c.value));
const PATTERN_VALUES = new Set(PATTERNS.map((p) => p.value));
const BG_VALUES = new Set(BG_THEMES.map((b) => b.value));
const FUR_VALUES = new Set(FUR_COLORS.map((f) => f.value));

/**
 * Kustomisasi kucing: ganti nama, nama panggilan, warna bulu,
 * warna kalung, pola bulu, dan tema panggung.
 * Hanya member pet yang bisa mengubah. Semua nilai divalidasi di server.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ petId: string }> }
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const { petId } = await params;
    const body = await req.json();

    const membership = await prisma.petMember.findFirst({
      where: { petId, userId },
      include: { pet: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const data: Record<string, string | null> = {};

    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (name.length < 2 || name.length > 20) {
        return NextResponse.json(
          { error: "Nama kucing harus 2-20 karakter." },
          { status: 400 }
        );
      }
      data.name = name;
    }
    if (body.nickname !== undefined) {
      const nickname =
        typeof body.nickname === "string" ? body.nickname.trim() : "";
      if (nickname.length > 24) {
        return NextResponse.json(
          { error: "Nama panggilan maksimal 24 karakter." },
          { status: 400 }
        );
      }
      data.nickname = nickname || null;
    }
    if (body.furColor !== undefined) {
      if (!FUR_VALUES.has(body.furColor)) {
        return NextResponse.json(
          { error: "Warna bulu tidak valid." },
          { status: 400 }
        );
      }
      data.furColor = body.furColor;
    }
    if (body.collarColor !== undefined) {
      if (!COLLAR_VALUES.has(body.collarColor)) {
        return NextResponse.json(
          { error: "Warna kalung tidak valid." },
          { status: 400 }
        );
      }
      data.collarColor = body.collarColor;
    }
    if (body.pattern !== undefined) {
      if (!PATTERN_VALUES.has(body.pattern)) {
        return NextResponse.json({ error: "Pola bulu tidak valid." }, { status: 400 });
      }
      data.pattern = body.pattern;
    }
    if (body.bgTheme !== undefined) {
      if (!BG_VALUES.has(body.bgTheme)) {
        return NextResponse.json(
          { error: "Tema panggung tidak valid." },
          { status: 400 }
        );
      }
      data.bgTheme = body.bgTheme;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "Tidak ada perubahan yang dikirim." },
        { status: 400 }
      );
    }

    const pet = await prisma.pet.update({
      where: { id: petId },
      data,
    });

    return NextResponse.json({ pet });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menyimpan kustomisasi." },
      { status: 500 }
    );
  }
}
