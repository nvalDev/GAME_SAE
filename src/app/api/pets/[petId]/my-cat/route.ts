import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

/**
 * Kustomisasi nama kucing PERSONAL + tujuan kucing milik pengguna
 * yang sedang login (disimpan di PetMember miliknya sendiri).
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
    });
    if (!membership) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const data: Record<string, string | null> = {};

    if (body.catName !== undefined) {
      const catName = typeof body.catName === "string" ? body.catName.trim() : "";
      if (catName.length > 20) {
        return NextResponse.json(
          { error: "Nama kucingmu maksimal 20 karakter." },
          { status: 400 }
        );
      }
      data.catName = catName || null;
    }
    if (body.catPurpose !== undefined) {
      const catPurpose =
        typeof body.catPurpose === "string" ? body.catPurpose.trim() : "";
      if (catPurpose.length > 40) {
        return NextResponse.json(
          { error: "Tujuan kucingmu maksimal 40 karakter." },
          { status: 400 }
        );
      }
      data.catPurpose = catPurpose || null;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "Tidak ada perubahan yang dikirim." },
        { status: 400 }
      );
    }

    const member = await prisma.petMember.update({
      where: { petId_userId: { petId, userId } },
      data,
    });

    return NextResponse.json({ member });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menyimpan nama kucing." },
      { status: 500 }
    );
  }
}
