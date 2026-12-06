import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }
    const membership = await prisma.petMember.findFirst({
      where: { userId },
      include: { pet: true },
    });
    if (!membership) {
      return NextResponse.json({ hasPet: false }, { status: 200 });
    }
    const pet = membership.pet;
    const members = await prisma.petMember.findMany({
      where: { petId: pet.id },
      // Tanpa user utuh: passwordHash tidak boleh ikut terkirim ke client.
      select: {
        id: true,
        userId: true,
        catName: true,
        catPurpose: true,
        isMeTimeMode: true,
        meTimeNote: true,
        joinedAt: true,
        lastSeenAt: true,
        user: { select: { id: true, name: true, email: true, image: true } },
      },
      orderBy: { joinedAt: "asc" },
    });
    const partner = members.find((m) => m.userId !== userId) ?? null;
    return NextResponse.json({
      hasPet: true,
      petId: pet.id,
      pet,
      members,
      partner,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal mengambil data pet." },
      { status: 500 }
    );
  }
}
