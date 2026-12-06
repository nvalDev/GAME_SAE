import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { catWhoFromUser, type CatWho } from "@/lib/catSprites";
import { isNoteEmotion, spriteFileForEmotion } from "@/lib/emotions";

const MAX_BYTES = 2_000_000;

/**
 * Upload foto kustomisasi (sudah di-crop kotak 512px di client):
 *  - kind=sprite: foto kucing per emosi -> BYTEA (disajikan /api/cat-asset/...)
 *  - kind=photo:  foto profil orang tua -> BYTEA (disajikan /api/cat-asset/...)
 * Hanya member pet yang bisa mengubah.
 */
export async function POST(req: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Belum terautentikasi." }, { status: 401 });
    }

    const membership = await prisma.petMember.findFirst({ where: { userId } });
    if (!membership) {
      return NextResponse.json(
        { error: "Kamu belum jadi member pet mana pun." },
        { status: 403 }
      );
    }

    // Kustomisasi bersifat PERSONAL: hanya boleh mengganti milik sendiri.
    const me = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    });
    const ownWho = catWhoFromUser(me);

    const form = await req.formData();
    const kind = String(form.get("kind") ?? "");
    const whoRaw = String(form.get("who") ?? "");
    const emotionRaw = form.get("emotion") ? String(form.get("emotion")) : null;
    const file = form.get("file");

    if (whoRaw !== "daniel" && whoRaw !== "sae") {
      return NextResponse.json({ error: "Siapa yang tidak valid." }, { status: 400 });
    }
    const who: CatWho = whoRaw;
    if (!ownWho || ownWho !== who) {
      return NextResponse.json(
        { error: "Kustomisasi bersifat personal — kamu hanya bisa mengganti foto kucing dan profilmu sendiri." },
        { status: 403 }
      );
    }
    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: "File foto kosong." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Ukuran foto maksimal 2MB." },
        { status: 400 }
      );
    }

    // Disimpan sebagai BYTEA di Neon (aman di Vercel/serverless tanpa
    // persistent disk) dan disajikan lewat /api/cat-asset/...
    let assetKind: string;
    let assetEmotion: string;
    let pubPath: string;

    if (kind === "sprite") {
      if (!isNoteEmotion(emotionRaw)) {
        return NextResponse.json({ error: "Emosi tidak valid." }, { status: 400 });
      }
      const fileName = spriteFileForEmotion(who, emotionRaw);
      assetKind = "sprite";
      assetEmotion = fileName.slice(who.length + 1).replace(/\.png$/, "");
      pubPath = `/api/cat-asset/${who}/${assetEmotion}`;
    } else if (kind === "photo") {
      assetKind = "photo";
      assetEmotion = "";
      pubPath = `/api/cat-asset/${who}/photo`;
    } else {
      return NextResponse.json({ error: "Jenis upload tidak valid." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    await prisma.catCustomAsset.upsert({
      where: { who_kind_emotion: { who, kind: assetKind, emotion: assetEmotion } },
      create: { who, kind: assetKind, emotion: assetEmotion, data: buffer },
      update: { data: buffer },
    });

    return NextResponse.json({ ok: true, kind, who, emotion: emotionRaw, src: pubPath });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Upload gagal." },
      { status: 500 }
    );
  }
}
