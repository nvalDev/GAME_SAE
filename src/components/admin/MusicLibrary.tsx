"use client";

import { useRef, useState, type FormEvent } from "react";
import type { MusicTrackView, PlaylistView } from "@/lib/music";

/**
 * Database lagu backsound panggung (admin Daniel & SAE).
 * Upload lagu baru, dengarkan pratinjaunya, atau hapus dari database.
 * Menghapus lagu tidak merusak botol pesan yang memakainya — snapshot
 * lagu di kapsul tetap disimpan oleh server.
 */
export default function MusicLibrary({
  initialTracks,
  initialPlaylists,
}: {
  initialTracks: MusicTrackView[];
  initialPlaylists: PlaylistView[];
}) {
  const [tracks, setTracks] = useState<MusicTrackView[]>(initialTracks);
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [fileLabel, setFileLabel] = useState("Belum ada file dipilih");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Sumber penambahan: file upload atau YouTube (referensi video)
  const [source, setSource] = useState<"file" | "youtube">("file");
  const [ytQuery, setYtQuery] = useState("");
  const [ytResults, setYtResults] = useState<
    Array<{ videoId: string; title: string; channelTitle: string | null; thumbnail: string | null }>
  >([]);
  const [ytPick, setYtPick] = useState<{ videoId: string; title: string; channelTitle: string | null } | null>(null);
  const [ytBusy, setYtBusy] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  // --- Playlist YouTube (CRUD) ---
  const [playlists, setPlaylists] = useState<PlaylistView[]>(initialPlaylists);
  const [plTitle, setPlTitle] = useState("");
  const [plDesc, setPlDesc] = useState("");
  const [plQuery, setPlQuery] = useState("");
  const [plResults, setPlResults] = useState<typeof ytResults>([]);
  const [plPick, setPlPick] = useState<{ videoId: string; title: string; channelTitle: string | null } | null>(null);
  const [plTargetId, setPlTargetId] = useState<string>(initialPlaylists[0]?.id ?? "");
  const [plBusy, setPlBusy] = useState(false);
  const [plError, setPlError] = useState<string | null>(null);
  const [confirmDeletePlaylistId, setConfirmDeletePlaylistId] = useState<string | null>(null);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const file = fileRef.current?.files?.[0];
    if (!title.trim()) {
      setError("Judul lagunya dulu ya ♥");
      return;
    }
    if (!file) {
      setError("Pilih file lagunya dulu ya ♥");
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("title", title.trim());
      form.set("artist", artist.trim());
      const res = await fetch("/api/admin/music", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menambahkan lagu.");
      setTracks((prev) => [...prev, data.track as MusicTrackView]);
      setTitle("");
      setArtist("");
      setFileLabel("Belum ada file dipilih");
      if (fileRef.current) fileRef.current.value = "";
      setNotice("Lagunya masuk database ♥ Sekarang bisa diputar di panggung.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambahkan lagu.");
    } finally {
      setBusy(false);
    }
  };

  const searchYoutube = async () => {
    const q = ytQuery.trim();
    if (!q || ytBusy) return;
    setYtBusy(true);
    setYtError(null);
    setError(null);
    try {
      const res = await fetch(`/api/music/youtube/search?q=${encodeURIComponent(q)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Pencarian YouTube gagal ♥");
      const results = (data.results ?? []) as typeof ytResults;
      setYtResults(results);
      if (results.length === 0) {
        setYtError("Hasilnya kosong... coba kata kunci lain ya ♥");
      }
    } catch (err) {
      setYtError(err instanceof Error ? err.message : "Pencarian YouTube gagal ♥");
      setYtResults([]);
    } finally {
      setYtBusy(false);
    }
  };

  const addYoutubeTrack = async () => {
    if (!ytPick || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/music", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ youtube: ytPick }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menambahkan lagu YouTube.");
      const track = data.track as MusicTrackView;
      if (data.alreadyExists) {
        setNotice("Lagunya sudah ada di database ♥");
      } else {
        setTracks((prev) => [...prev, track]);
        setNotice("Lagu YouTube-nya masuk database ♥ Sekarang bisa jadi backsound & isi botol.");
      }
      setYtPick(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambahkan lagu YouTube.");
    } finally {
      setBusy(false);
    }
  };

  const searchPlaylistYoutube = async () => {
    const q = plQuery.trim();
    if (!q || plBusy) return;
    setPlBusy(true);
    setPlError(null);
    try {
      const res = await fetch(`/api/music/youtube/search?q=${encodeURIComponent(q)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Pencarian YouTube gagal ♥");
      const results = (data.results ?? []) as typeof plResults;
      setPlResults(results);
      if (results.length === 0) setPlError("Hasilnya kosong... coba kata kunci lain ya ♥");
    } catch (err) {
      setPlError(err instanceof Error ? err.message : "Pencarian YouTube gagal ♥");
      setPlResults([]);
    } finally {
      setPlBusy(false);
    }
  };

  const createPlaylist = async () => {
    if (!plTitle.trim() || plBusy) return;
    setPlBusy(true);
    setPlError(null);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/music/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: plTitle.trim(), description: plDesc.trim() || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal membuat playlist.");
      const created = data.playlist as PlaylistView;
      setPlaylists((prev) => [...prev, created]);
      if (!plTargetId) setPlTargetId(created.id);
      setPlTitle("");
      setPlDesc("");
      setNotice("Playlistnya jadi ♥ Sekarang tinggal tambahkan lagu-lagunya.");
    } catch (err) {
      setPlError(err instanceof Error ? err.message : "Gagal membuat playlist.");
    } finally {
      setPlBusy(false);
    }
  };

  const addToPlaylist = async () => {
    if (!plPick || !plTargetId || plBusy) return;
    setPlBusy(true);
    setPlError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/music/playlists/${plTargetId}/tracks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plPick),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menambah lagu ke playlist.");
      const track = data.track as PlaylistView["tracks"][number];
      if (data.alreadyExists) {
        setNotice("Lagunya sudah ada di playlist itu ♥");
      } else {
        setPlaylists((prev) =>
          prev.map((p) =>
            p.id === plTargetId ? { ...p, tracks: [...p.tracks, track] } : p
          )
        );
        setNotice("Lagunya masuk playlist ♥");
      }
      setPlPick(null);
    } catch (err) {
      setPlError(err instanceof Error ? err.message : "Gagal menambah lagu ke playlist.");
    } finally {
      setPlBusy(false);
    }
  };

  const removeFromPlaylist = async (playlistId: string, trackId: string) => {
    if (plBusy) return;
    setPlBusy(true);
    setPlError(null);
    try {
      const res = await fetch(`/api/admin/music/playlists/${playlistId}/tracks/${trackId}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal mengeluarkan lagu dari playlist.");
      setPlaylists((prev) =>
        prev.map((p) =>
          p.id === playlistId
            ? { ...p, tracks: p.tracks.filter((t) => t.id !== trackId) }
            : p
        )
      );
    } catch (err) {
      setPlError(err instanceof Error ? err.message : "Gagal mengeluarkan lagu dari playlist.");
    } finally {
      setPlBusy(false);
    }
  };

  const movePlaylistTrack = async (playlistId: string, trackId: string, direction: "up" | "down") => {
    if (plBusy) return;
    setPlBusy(true);
    setPlError(null);
    try {
      const res = await fetch(`/api/admin/music/playlists/${playlistId}/tracks/${trackId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menggeser lagu.");
      const order = (data.order ?? []) as string[];
      if (order.length > 0) {
        setPlaylists((prev) =>
          prev.map((p) => {
            if (p.id !== playlistId) return p;
            const byId = new Map(p.tracks.map((t) => [t.id, t]));
            return {
              ...p,
              tracks: order
                .map((id) => byId.get(id))
                .filter((t): t is PlaylistView["tracks"][number] => !!t),
            };
          })
        );
      }
    } catch (err) {
      setPlError(err instanceof Error ? err.message : "Gagal menggeser lagu.");
    } finally {
      setPlBusy(false);
    }
  };

  const deletePlaylist = async (id: string) => {
    if (plBusy) return;
    setPlBusy(true);
    setPlError(null);
    try {
      const res = await fetch(`/api/admin/music/playlists/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menghapus playlist.");
      setPlaylists((prev) => prev.filter((p) => p.id !== id));
      setConfirmDeletePlaylistId(null);
      if (plTargetId === id) setPlTargetId("");
      setNotice("Playlistnya terhapus. Tenang, lagu di database tetap aman ♥");
    } catch (err) {
      setPlError(err instanceof Error ? err.message : "Gagal menghapus playlist.");
    } finally {
      setPlBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/music/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Gagal menghapus lagu.");
      setTracks((prev) => prev.filter((t) => t.id !== id));
      setConfirmDeleteId(null);
      setNotice("Lagunya terhapus dari database. Botol pesan yang memakainya tetap aman ♥");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus lagu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pixel-card p-5 animate-fade-in-up" aria-label="Database lagu panggung">
      <h2 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-1">
        ★ DATABASE LAGU PANGGUNG ★
      </h2>
      <p className="font-pixel-body text-lg leading-tight text-[#8A6F80] mb-4">
        Lagu di sini jadi backsound panggung (dengan toggle di dashboard) dan bisa
        dibungkus ke botol pesan berjangka — biar pas botolnya dibuka, pesan + lagunya
        terasa sekali ♥
      </p>

      <div className="flex flex-wrap gap-1.5 mb-3" role="radiogroup" aria-label="Sumber lagu database">
        <button
          type="button"
          role="radio"
          aria-checked={source === "file"}
          onClick={() => setSource("file")}
          className={`pixel-btn font-pixel-body text-base px-3 py-1.5 leading-none ${
            source === "file" ? "bg-[#FF8F5E] text-white" : "bg-[#FFF3EC] text-[#8A6F80]"
          }`}
          style={{ borderColor: source === "file" ? "#FF8F5E" : "#4A3B47" }}
        >
          ♪ File lagu
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={source === "youtube"}
          onClick={() => setSource("youtube")}
          className={`pixel-btn font-pixel-body text-base px-3 py-1.5 leading-none ${
            source === "youtube" ? "bg-[#F43F5E] text-white" : "bg-[#FFF3EC] text-[#F43F5E]"
          }`}
          style={{ borderColor: source === "youtube" ? "#F43F5E" : "#4A3B47" }}
        >
          ▶ YouTube Music
        </button>
      </div>

      {source === "file" && (
      <form onSubmit={handleUpload} className="space-y-3 mb-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="music-title" className="font-pixel block text-[9px] text-[#8A6F80] mb-1.5">
              ♪ JUDUL LAGU
            </label>
            <input
              id="music-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder="Mis: lagu sore buat SAE"
              className="pixel-input font-pixel-body w-full px-3 py-2 text-xl leading-none"
            />
          </div>
          <div>
            <label htmlFor="music-artist" className="font-pixel block text-[9px] text-[#8A6F80] mb-1.5">
              ★ ARTIS (OPSIONAL)
            </label>
            <input
              id="music-artist"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              maxLength={80}
              placeholder="Mis: radio kamar"
              className="pixel-input font-pixel-body w-full px-3 py-2 text-xl leading-none"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="pixel-btn bg-[#FF8F5E] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed cursor-pointer">
            ♪ PILIH FILE LAGU
            <input
              ref={fileRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.ogg,.wav,.webm"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                setFileLabel(f ? f.name : "Belum ada file dipilih");
              }}
            />
          </label>
          <span className="font-pixel-body text-lg leading-none text-[#8A6F80] truncate max-w-[260px]">
            {fileLabel}
          </span>
          <button
            type="submit"
            disabled={busy}
            className="pixel-btn bg-[#FF5C97] text-white font-pixel text-[8px] px-4 py-2.5 leading-relaxed ml-auto disabled:opacity-60"
          >
            {busy ? "..." : "TAMBAH LAGU ♥"}
          </button>
        </div>
        <p className="font-pixel-body text-base leading-none text-[#B08CA0]">
          Format: mp3/m4a/ogg/wav/webm · maks 15MB
        </p>
      </form>
      )}

      {source === "youtube" && (
        <div className="mb-4 space-y-2">
          <div className="flex gap-2">
            <input
              value={ytQuery}
              onChange={(e) => setYtQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void searchYoutube();
                }
              }}
              placeholder="Cari lagu di YouTube Music... mis: lagu sore buat SAE"
              aria-label="Cari lagu YouTube untuk database"
              className="pixel-input font-pixel-body flex-1 min-w-0 px-3 py-2 text-xl leading-none"
              maxLength={100}
            />
            <button
              type="button"
              disabled={ytBusy || !ytQuery.trim()}
              onClick={() => void searchYoutube()}
              className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 flex-none disabled:opacity-60"
            >
              {ytBusy ? "..." : "CARI ▶"}
            </button>
          </div>
          {ytError && (
            <p role="alert" className="font-pixel-body text-lg leading-tight text-[#9B1C31]">
              ⚠ {ytError}
            </p>
          )}
          {ytResults.length > 0 && (
            <ul className="space-y-1.5 max-h-64 overflow-y-auto overscroll-contain pr-1">
              {ytResults.map((r) => {
                const picked = ytPick?.videoId === r.videoId;
                return (
                  <li key={r.videoId}>
                    <button
                      type="button"
                      onClick={() =>
                        setYtPick({ videoId: r.videoId, title: r.title, channelTitle: r.channelTitle })
                      }
                      aria-pressed={picked}
                      className={`w-full flex items-center gap-2 text-left border-2 px-2 py-1 ${
                        picked
                          ? "border-[#FF5C97] bg-[#FFF0F6] shadow-[3px_3px_0_#FF5C97]"
                          : "border-[#4A3B47] bg-[#FFF3EC] shadow-[2px_2px_0_#4A3B47]"
                      }`}
                    >
                      {r.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.thumbnail} alt="" className="w-16 h-10 object-cover border border-[#4A3B47] flex-none" />
                      ) : (
                        <span className="font-pixel text-[#F43F5E] flex-none">▶</span>
                      )}
                      <span className="flex-1 min-w-0">
                        <span className="font-pixel-body block text-lg leading-tight text-[#4A3B47] truncate">{r.title}</span>
                        <span className="font-pixel-body block text-sm leading-none text-[#8A6F80] truncate">
                          {r.channelTitle ?? "YouTube Music"}
                        </span>
                      </span>
                      {picked && <span className="font-pixel text-[#FF5C97] text-[8px] flex-none">♥ DIPILIH</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!ytPick || busy}
              onClick={() => void addYoutubeTrack()}
              className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-4 py-2.5 leading-relaxed disabled:opacity-60"
            >
              {busy ? "..." : "▶ TAMBAH KE DATABASE ♥"}
            </button>
            <p className="font-pixel-body text-base leading-tight text-[#B08CA0]">
              Lagunya tidak diunduh — cukup referensi videonya yang disimpan, lalu
              diputar lewat embed di panggung &amp; botol ♥
            </p>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="pixel-error font-pixel-body px-3 py-2 text-lg leading-tight mb-3">
          ⚠ {error}
        </p>
      )}
      {notice && (
        <p role="status" className="font-pixel-body px-3 py-2 text-lg leading-tight mb-3 border-2 border-[#2BB87E] bg-[#E2F8EE] text-[#14532d]">
          ♥ {notice}
        </p>
      )}

      {tracks.length === 0 ? (
        <p className="font-pixel-body text-xl text-[#B08CA0] leading-tight">
          Belum ada lagu di database... tambah yang pertama ya, Daniel ♥
        </p>
      ) : (
        <ul className="space-y-2">
          {tracks.map((t) => (
            <li
              key={t.id}
              className="flex flex-wrap items-center gap-3 border-2 border-[#4A3B47] bg-[#FFF3EC] shadow-[3px_3px_0_#4A3B47] px-3 py-2"
            >
              <span className="font-pixel text-[#FF5C97] text-sm flex-none">♪</span>
              <span className="flex-1 min-w-[160px]">
                <span className="font-pixel-body block text-xl leading-tight text-[#4A3B47] truncate">
                  {t.title}
                  {t.artist ? <span className="text-[#8A6F80]"> — {t.artist}</span> : null}{" "}
                  <span className={t.source === "youtube" ? "text-[#F43F5E] text-base" : "text-[#B08CA0] text-base"}>
                    {t.source === "youtube" ? "▶ YT" : "♪ FILE"}
                  </span>
                </span>
                {t.source === "youtube" && t.youtubeId ? (
                  <iframe
                    title={`Pratinjau ${t.title}`}
                    src={`https://www.youtube.com/embed/${t.youtubeId}`}
                    className="block w-56 max-w-full aspect-video mt-1 border-2 border-[#4A3B47] bg-black"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  // eslint-disable-next-line jsx-a11y/media-has-caption
                  <audio controls preload="none" src={t.url} className="block w-56 max-w-full mt-1" />
                )}
              </span>
              {confirmDeleteId === t.id ? (
                <span className="flex items-center gap-2 flex-none">
                  <span className="font-pixel-body text-lg leading-none text-[#9B1C31]">Hapus?</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(t.id)}
                    className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed disabled:opacity-60"
                  >
                    YA, HAPUS
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="pixel-btn bg-white text-[#8A6F80] font-pixel text-[8px] px-3 py-2 leading-relaxed"
                  >
                    BATAL
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(t.id)}
                  className="pixel-btn bg-white text-[#F43F5E] font-pixel text-[8px] px-3 py-2 leading-relaxed flex-none"
                  style={{ borderColor: "#F43F5E" }}
                >
                  🗑 HAPUS
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Playlist YouTube: CRUD untuk backsound berurutan di panggung */}
      <div className="mt-6 pt-5 border-t-[3px] border-dashed border-[#FFC9DE]">
        <h3 className="font-pixel text-[10px] sm:text-xs text-[#D94F7C] leading-relaxed mb-1">
          ▶ PLAYLIST YOUTUBE ★
        </h3>
        <p className="font-pixel-body text-lg leading-tight text-[#8A6F80] mb-3">
          Playlist di sini bisa diputar berurutan sebagai backsound (tombol ♥ Playlist
          di bar musik panggung) — lagunya lanjut sendiri satu per satu ♥
        </p>

        {plError && (
          <p role="alert" className="pixel-error font-pixel-body px-3 py-2 text-lg leading-tight mb-3">
            ⚠ {plError}
          </p>
        )}

        {/* Buat playlist baru */}
        <div className="grid sm:grid-cols-2 gap-3 mb-3">
          <input
            value={plTitle}
            onChange={(e) => setPlTitle(e.target.value)}
            maxLength={80}
            placeholder="Judul playlist... mis: sore buat SAE"
            aria-label="Judul playlist baru"
            className="pixel-input font-pixel-body w-full px-3 py-2 text-xl leading-none"
          />
          <input
            value={plDesc}
            onChange={(e) => setPlDesc(e.target.value)}
            maxLength={200}
            placeholder="Deskripsi (opsional)"
            aria-label="Deskripsi playlist"
            className="pixel-input font-pixel-body w-full px-3 py-2 text-xl leading-none"
          />
        </div>
        <button
          type="button"
          disabled={plBusy || !plTitle.trim()}
          onClick={() => void createPlaylist()}
          className="pixel-btn bg-[#FF8F5E] text-white font-pixel text-[8px] px-4 py-2.5 leading-relaxed disabled:opacity-60 mb-4"
        >
          {plBusy ? "..." : "BUAT PLAYLIST ♥"}
        </button>

        {/* Cari lagu lalu tambahkan ke playlist terpilih */}
        <div className="flex gap-2 mb-2">
          <input
            value={plQuery}
            onChange={(e) => setPlQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void searchPlaylistYoutube();
              }
            }}
            placeholder="Cari lagu YouTube buat playlist..."
            aria-label="Cari lagu YouTube untuk playlist"
            className="pixel-input font-pixel-body flex-1 min-w-0 px-3 py-2 text-xl leading-none"
            maxLength={100}
          />
          <button
            type="button"
            disabled={plBusy || !plQuery.trim()}
            onClick={() => void searchPlaylistYoutube()}
            className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 flex-none disabled:opacity-60"
          >
            {plBusy ? "..." : "CARI ▶"}
          </button>
        </div>
        {plResults.length > 0 && (
          <ul className="space-y-1.5 mb-3 max-h-56 overflow-y-auto overscroll-contain pr-1">
            {plResults.map((r) => {
              const picked = plPick?.videoId === r.videoId;
              return (
                <li key={r.videoId}>
                  <button
                    type="button"
                    onClick={() => setPlPick({ videoId: r.videoId, title: r.title, channelTitle: r.channelTitle })}
                    aria-pressed={picked}
                    className={`w-full flex items-center gap-2 text-left border-2 px-2 py-1 ${
                      picked
                        ? "border-[#FF5C97] bg-[#FFF0F6] shadow-[3px_3px_0_#FF5C97]"
                        : "border-[#4A3B47] bg-[#FFF3EC] shadow-[2px_2px_0_#4A3B47]"
                    }`}
                  >
                    {r.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.thumbnail} alt="" className="w-14 h-9 object-cover border border-[#4A3B47] flex-none" />
                    ) : (
                      <span className="font-pixel text-[#F43F5E] flex-none">▶</span>
                    )}
                    <span className="flex-1 min-w-0">
                      <span className="font-pixel-body block text-lg leading-tight text-[#4A3B47] truncate">{r.title}</span>
                      <span className="font-pixel-body block text-sm leading-none text-[#8A6F80] truncate">
                        {r.channelTitle ?? "YouTube Music"}
                      </span>
                    </span>
                    {picked && <span className="font-pixel text-[#FF5C97] text-[8px] flex-none">♥ DIPILIH</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <select
            value={plTargetId}
            onChange={(e) => setPlTargetId(e.target.value)}
            aria-label="Playlist tujuan"
            className="pixel-input font-pixel-body text-lg leading-none px-2 py-1.5 max-w-full"
          >
            {playlists.length === 0 && <option value="">Belum ada playlist</option>}
            {playlists.map((p) => (
              <option key={p.id} value={p.id}>
                ♪ {p.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={plBusy || !plPick || !plTargetId}
            onClick={() => void addToPlaylist()}
            className="pixel-btn bg-[#FF5C97] text-white font-pixel text-[8px] px-4 py-2.5 leading-relaxed disabled:opacity-60"
          >
            {plBusy ? "..." : "＋ TAMBAH KE PLAYLIST ♥"}
          </button>
        </div>

        {playlists.length === 0 ? (
          <p className="font-pixel-body text-xl text-[#B08CA0] leading-tight">
            Belum ada playlist... buat yang pertama ya, Daniel ♥
          </p>
        ) : (
          <ul className="space-y-3">
            {playlists.map((p) => (
              <li key={p.id} className="border-2 border-[#4A3B47] bg-[#FFF3EC] shadow-[3px_3px_0_#4A3B47] px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="font-pixel-body text-xl leading-tight text-[#4A3B47] flex-1 min-w-[140px] truncate">
                    ▶ {p.title}
                    <span className="text-[#8A6F80]"> · {p.tracks.length} lagu</span>
                  </span>
                  {confirmDeletePlaylistId === p.id ? (
                    <span className="flex items-center gap-2 flex-none">
                      <span className="font-pixel-body text-lg leading-none text-[#9B1C31]">Hapus playlist?</span>
                      <button
                        type="button"
                        disabled={plBusy}
                        onClick={() => void deletePlaylist(p.id)}
                        className="pixel-btn bg-[#F43F5E] text-white font-pixel text-[8px] px-3 py-2 leading-relaxed disabled:opacity-60"
                      >
                        YA, HAPUS
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePlaylistId(null)}
                        className="pixel-btn bg-white text-[#8A6F80] font-pixel text-[8px] px-3 py-2 leading-relaxed"
                      >
                        BATAL
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePlaylistId(p.id)}
                      className="pixel-btn bg-white text-[#F43F5E] font-pixel text-[8px] px-3 py-2 leading-relaxed flex-none"
                      style={{ borderColor: "#F43F5E" }}
                    >
                      🗑 HAPUS PLAYLIST
                    </button>
                  )}
                </div>
                {p.description && (
                  <p className="font-pixel-body text-base leading-tight text-[#8A6F80] mb-1.5">{p.description}</p>
                )}
                {p.tracks.length === 0 ? (
                  <p className="font-pixel-body text-lg leading-tight text-[#B08CA0]">
                    Masih kosong... tambahkan lagu dari pencarian di atas ya ♥
                  </p>
                ) : (
                  <ol className="space-y-1">
                    {p.tracks.map((t, i) => (
                      <li key={t.id} className="flex items-center gap-2 border border-[#FFC9DE] bg-white px-2 py-1">
                        <span className="font-pixel text-[8px] text-[#D94F7C] w-6 flex-none">{i + 1}.</span>
                        <span className="flex-1 min-w-0">
                          <span className="font-pixel-body block text-lg leading-tight text-[#4A3B47] truncate">
                            {t.title}
                            {t.channelTitle ? <span className="text-[#8A6F80]"> — {t.channelTitle}</span> : null}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={plBusy || i === 0}
                          onClick={() => void movePlaylistTrack(p.id, t.id, "up")}
                          aria-label={`Geser ${t.title} ke atas`}
                          className="pixel-btn bg-white text-[#4A3B47] font-pixel text-[9px] px-2 py-1 leading-none flex-none disabled:opacity-40"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={plBusy || i === p.tracks.length - 1}
                          onClick={() => void movePlaylistTrack(p.id, t.id, "down")}
                          aria-label={`Geser ${t.title} ke bawah`}
                          className="pixel-btn bg-white text-[#4A3B47] font-pixel text-[9px] px-2 py-1 leading-none flex-none disabled:opacity-40"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          disabled={plBusy}
                          onClick={() => void removeFromPlaylist(p.id, t.id)}
                          aria-label={`Keluarkan ${t.title} dari playlist`}
                          className="pixel-btn bg-white text-[#F43F5E] font-pixel text-[8px] px-2 py-1 leading-none flex-none disabled:opacity-60"
                          style={{ borderColor: "#F43F5E" }}
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
