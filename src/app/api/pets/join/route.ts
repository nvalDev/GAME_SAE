import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { MAX_MEMBERS_PER_PET } from "@/lib/constants";

export async function POST(req: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }

    const { inviteCode } = await req.json();
    if (!inviteCode) {
      return NextResponse.json({ error: "Invite code wajib diisi." }, { status: 400 });
    }

    const pet = await prisma.pet.findUnique({
      where: { inviteCode: String(inviteCode).trim().toUpperCase() },
    });
    if (!pet) {
      return NextResponse.json({ error: "Invite code tidak valid." }, { status: 404 });
    }

    const memberCount = await prisma.petMember.count({
      where: { petId: pet.id },
    });
    if (memberCount >= MAX_MEMBERS_PER_PET) {
      return NextResponse.json(
        { error: "Kucing ini sudah memiliki pasangan penuh (maksimal 2 player)." },
        { status: 400 }
      );
    }

    const existing = await prisma.petMember.findUnique({
      where: { petId_userId: { petId: pet.id, userId } },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Kamu sudah menjadi member dari kucing ini." },
        { status: 409 }
      );
    }

    const member = await prisma.petMember.create({
      data: { petId: pet.id, userId },
    });

    return NextResponse.json({ petId: pet.id, member });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal bergabung." },
      { status: 500 }
    );
  }
}
