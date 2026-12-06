"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

/**
 * Pemilih bulan admin — navigasi SPA via router.push (bukan submit form
 * biasa yang memuat ulang seluruh halaman dan mematikan backsound).
 */
export default function MonthPicker({ defaultValue }: { defaultValue: string }) {
  const router = useRouter();
  const [month, setMonth] = useState(defaultValue);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Pertahankan parameter lain (?section= dari AdminShell) — hanya bulan yang berubah.
    const params = new URLSearchParams(window.location.search);
    if (month) params.set("month", month);
    else params.delete("month");
    const q = params.toString();
    router.push(`/admin${q ? `?${q}` : ""}`);
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="month" className="font-pixel block text-[9px] text-[#8A6F80] mb-2">
          ◆ PILIH BULAN
        </label>
        <input
          id="month"
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="pixel-input font-pixel-body px-3 py-2 text-xl leading-none"
        />
      </div>
      <button
        type="submit"
        className="pixel-btn font-pixel bg-[#A183F5] text-white text-[10px] px-4 py-3 leading-relaxed"
      >
        LIHAT REKAP
      </button>
    </form>
  );
}
