"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FUR_COLORS } from "@/lib/constants";
import CatSprite from "@/components/cats/CatSprite";

export default function PetSetup() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [furColor, setFurColor] = useState<string>("orange");
  const [anniversary, setAnniversary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/pets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          furColor,
          anniversaryStartDate: anniversary
            ? new Date(anniversary).toISOString()
            : new Date().toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal membuat kucing.");
        return;
      }
      router.push(`/pet/${data.petId}`);
      router.refresh();
    } catch {
      setError("Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pixel-bg min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center animate-fade-in-up">
          <h1 className="font-pixel pixel-title-shadow text-[#FF5C97] text-base sm:text-2xl leading-[1.8]">
            RUMAH EMENG
          </h1>
          <p className="font-pixel-body text-[#8A6F80] text-2xl leading-tight mt-2">
            Adopsi kucing pertamamu, pelan-pelan aja ya ♥
          </p>
        </div>

        {/* Preview kucing SAE */}
        <div className="flex justify-center animate-fade-in-up">
          <div className="w-36 sm:w-44">
            <CatSprite who="sae" expression="senang" label="KUCING SAE" />
          </div>
        </div>

        <div className="pixel-panel p-6 sm:p-8 animate-fade-in-up">
          <form onSubmit={handleCreate} className="space-y-5">
            <div>
              <label
                htmlFor="pet-name"
                className="font-pixel block text-[9px] sm:text-[10px] text-[#8A6F80] mb-2"
              >
                ♥ NAMA KUCINGMU
              </label>
              <p className="font-pixel-body text-base leading-tight text-[#B08CA0] mb-2">
                Nama panggilan kucingmu bisa diatur sendiri nanti di Kustomisasi ♥
              </p>
              <input
                id="pet-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="pixel-input font-pixel-body w-full px-4 py-2.5 text-[22px] leading-none"
                placeholder="Mis: Milo"
                required
              />
            </div>
            <div>
              <label
                htmlFor="pet-fur"
                className="font-pixel block text-[9px] sm:text-[10px] text-[#8A6F80] mb-2"
              >
                ★ WARNA / JENIS BULU
              </label>
              <select
                id="pet-fur"
                value={furColor}
                onChange={(e) => setFurColor(e.target.value)}
                className="pixel-input font-pixel-body w-full px-4 py-2.5 text-[22px] leading-none"
              >
                {FUR_COLORS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="pet-anniv"
                className="font-pixel block text-[9px] sm:text-[10px] text-[#8A6F80] mb-2"
              >
                ◆ TANGGAL MULAI BERTEMAN (OPSIONAL)
              </label>
              <input
                id="pet-anniv"
                type="date"
                value={anniversary}
                onChange={(e) => setAnniversary(e.target.value)}
                className="pixel-input font-pixel-body w-full px-4 py-2.5 text-[22px] leading-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="pixel-btn font-pixel w-full bg-[#FF5C97] text-white text-[10px] sm:text-xs py-3.5 leading-relaxed"
            >
              {loading ? "MEMUAT..." : "ADOPT KUCING BARU ♥"}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="pixel-error mt-5 px-4 py-2.5 font-pixel-body text-xl leading-tight"
            >
              ⚠ {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
