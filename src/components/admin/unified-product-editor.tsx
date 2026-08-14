"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ProductData } from "@/lib/product-types";
import { parseSizes } from "@/lib/product-types";
import { saveCompleteProductAction, type SaveProductActionResult } from "@/app/admin/actions";
import { getDisplayImageUrl } from "@/lib/image-helper";

interface ImageItem {
  id: string;
  type: "existing" | "new";
  url: string;
  file?: File;
}

interface VariantItem {
  id: string;
  colorName: string;
  sizesText: string;
  images: ImageItem[];
}

function coerceDiscountType(v: string | undefined): ProductData["discountType"] {
  if (v === "flat" || v === "percent" || v === "none") return v;
  return "none";
}

function initVariants(product: ProductData): VariantItem[] {
  return product.variants.map((v, vIdx) => ({
    id: `v_${vIdx}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    colorName: v.colorName,
    sizesText: v.sizes.join(", "),
    images: (v.images || []).map((imgUrl, imgIdx) => ({
      id: `img_${vIdx}_${imgIdx}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: "existing" as const,
      url: imgUrl
    }))
  }));
}

export function UnifiedProductEditor({ initialProduct }: { initialProduct: ProductData }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Basic Information State
  const [title, setTitle] = useState(initialProduct.title);
  const [description, setDescription] = useState(initialProduct.description);
  const [basePrice, setBasePrice] = useState<number>(initialProduct.basePrice);
  const [discountType, setDiscountType] = useState<ProductData["discountType"]>(() =>
    coerceDiscountType(initialProduct.discountType)
  );
  const [discountValue, setDiscountValue] = useState<number>(initialProduct.discountValue);
  const [whatsappNumber, setWhatsappNumber] = useState(initialProduct.whatsappNumber);
  const [callNumber, setCallNumber] = useState(initialProduct.callNumber);

  // Variants State
  const [variants, setVariants] = useState<VariantItem[]>(() => initVariants(initialProduct));

  // Feedback State
  const [notification, setNotification] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  // Live Price Calculation Preview
  const finalPrice = useMemo(() => {
    if (discountType === "flat") return Math.max(0, basePrice - discountValue);
    if (discountType === "percent") return Math.max(0, basePrice - (basePrice * discountValue) / 100);
    return basePrice;
  }, [basePrice, discountType, discountValue]);

  const percentOff = useMemo(() => {
    if (discountType === "percent") return Math.round(discountValue);
    if (discountType === "flat" && basePrice > 0) return Math.round((discountValue / basePrice) * 100);
    return 0;
  }, [basePrice, discountType, discountValue]);

  const waDigits = whatsappNumber.replace(/\D/g, "");
  const callDigits = callNumber.replace(/\D/g, "");

  // ── Variant Actions (0ms Instant State Updates) ──────────────────────────

  const handleAddVariant = () => {
    setIsDirty(true);
    setVariants((prev) => [
      ...prev,
      {
        id: `v_new_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        colorName: `কালার ${prev.length + 1}`,
        sizesText: "M, L, XL",
        images: []
      }
    ]);
  };

  const handleDuplicateVariant = (idx: number) => {
    setIsDirty(true);
    setVariants((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const duplicated: VariantItem = {
        id: `v_dup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        colorName: `${target.colorName} (কপি)`,
        sizesText: target.sizesText,
        images: target.images.map((img) => ({
          ...img,
          id: `img_dup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        }))
      };
      const next = [...prev];
      next.splice(idx + 1, 0, duplicated);
      return next;
    });
  };

  const handleDeleteVariant = (idx: number) => {
    if (variants.length <= 1) {
      alert("কমপক্ষে ১টি কালার ভ্যারিয়েন্ট থাকতে হবে।");
      return;
    }
    if (confirm("এই কালার ভ্যারিয়েন্ট এবং এর সব ছবি মুছে ফেলতে চান?")) {
      setIsDirty(true);
      setVariants((prev) => {
        // Clean up object URLs for new images in this deleted variant
        const target = prev[idx];
        if (target) {
          target.images.forEach((img) => {
            if (img.type === "new" && img.url.startsWith("blob:")) {
              URL.revokeObjectURL(img.url);
            }
          });
        }
        return prev.filter((_, i) => i !== idx);
      });
    }
  };

  const handleMoveVariant = (idx: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= variants.length) return;
    setIsDirty(true);
    setVariants((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
  };

  const handleColorNameChange = (idx: number, name: string) => {
    setIsDirty(true);
    setVariants((prev) => {
      const next = [...prev];
      if (next[idx]) {
        next[idx] = { ...next[idx], colorName: name };
      }
      return next;
    });
  };

  const handleSizesChange = (idx: number, sizes: string) => {
    setIsDirty(true);
    setVariants((prev) => {
      const next = [...prev];
      if (next[idx]) {
        next[idx] = { ...next[idx], sizesText: sizes };
      }
      return next;
    });
  };

  // ── Image Actions (0ms Instant State Updates) ────────────────────────────

  const handleAddImages = (vIdx: number, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsDirty(true);
    const newItems: ImageItem[] = Array.from(files).map((file, i) => ({
      id: `img_new_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`,
      type: "new",
      url: URL.createObjectURL(file),
      file
    }));

    setVariants((prev) => {
      const next = [...prev];
      if (next[vIdx]) {
        next[vIdx] = {
          ...next[vIdx],
          images: [...next[vIdx].images, ...newItems]
        };
      }
      return next;
    });
  };

  const handleDeleteImage = (vIdx: number, imgIdx: number) => {
    setIsDirty(true);
    setVariants((prev) => {
      const next = [...prev];
      const targetVariant = next[vIdx];
      if (!targetVariant) return prev;
      const targetImg = targetVariant.images[imgIdx];
      if (targetImg && targetImg.type === "new" && targetImg.url.startsWith("blob:")) {
        URL.revokeObjectURL(targetImg.url);
      }
      const nextImages = targetVariant.images.filter((_, i) => i !== imgIdx);
      next[vIdx] = { ...targetVariant, images: nextImages };
      return next;
    });
  };

  const handleMoveImage = (vIdx: number, imgIdx: number, direction: "left" | "right") => {
    const targetIdx = direction === "left" ? imgIdx - 1 : imgIdx + 1;
    const targetVariant = variants[vIdx];
    if (!targetVariant || targetIdx < 0 || targetIdx >= targetVariant.images.length) return;
    setIsDirty(true);
    setVariants((prev) => {
      const next = [...prev];
      const v = next[vIdx];
      if (!v) return prev;
      const nextImages = [...v.images];
      const temp = nextImages[imgIdx];
      nextImages[imgIdx] = nextImages[targetIdx];
      nextImages[targetIdx] = temp;
      next[vIdx] = { ...v, images: nextImages };
      return next;
    });
  };

  const handleSetCoverImage = (vIdx: number, imgIdx: number) => {
    if (imgIdx === 0) return;
    setIsDirty(true);
    setVariants((prev) => {
      const next = [...prev];
      const v = next[vIdx];
      if (!v) return prev;
      const nextImages = [...v.images];
      const [chosen] = nextImages.splice(imgIdx, 1);
      if (chosen) {
        nextImages.unshift(chosen);
      }
      next[vIdx] = { ...v, images: nextImages };
      return next;
    });
  };

  // ── Master Save Action ───────────────────────────────────────────────────

  const handleMasterSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setNotification(null);

    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("title", title);
        formData.append("description", description);
        formData.append("basePrice", String(basePrice));
        formData.append("discountType", discountType);
        formData.append("discountValue", String(discountValue));
        formData.append("whatsappNumber", whatsappNumber);
        formData.append("callNumber", callNumber);

        // Prepare variants and attach newly selected files
        const preparedVariants = variants.map((v, vIdx) => {
          const imageItems = v.images.map((img) => {
            if (img.type === "existing") {
              return { type: "existing", url: img.url };
            } else {
              if (img.file) {
                formData.append(`files_${vIdx}`, img.file);
              }
              return { type: "new" };
            }
          });

          return {
            colorName: v.colorName,
            sizes: parseSizes(v.sizesText),
            imageItems
          };
        });

        formData.append("variantsJson", JSON.stringify(preparedVariants));

        const result: SaveProductActionResult = await saveCompleteProductAction(formData);

        if (result.success && result.updatedProduct) {
          // Re-initialize local state with updated product data
          setTitle(result.updatedProduct.title);
          setDescription(result.updatedProduct.description);
          setBasePrice(result.updatedProduct.basePrice);
          setDiscountType(result.updatedProduct.discountType);
          setDiscountValue(result.updatedProduct.discountValue);
          setWhatsappNumber(result.updatedProduct.whatsappNumber);
          setCallNumber(result.updatedProduct.callNumber);
          setVariants(initVariants(result.updatedProduct));
          setIsDirty(false);

          setNotification({
            type: "success",
            text: result.message || "💾 সকল পরিবর্তন সফলভাবে সেভ হয়েছে!"
          });

          // Smoothly refresh server components
          router.refresh();
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          setNotification({
            type: "error",
            text: result.error || "পণ্য সংরক্ষণ করতে সমস্যা হয়েছে।"
          });
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } catch (err: any) {
        console.error("Master save error:", err);
        setNotification({
          type: "error",
          text: err?.message || "একটি অপ্রত্যাশিত সমস্যা হয়েছে। আবার চেষ্টা করুন।"
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  };

  return (
    <form onSubmit={handleMasterSave} className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 pb-24">
      {/* Sticky Master Header Bar */}
      <div className="sticky top-0 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3.5 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm transition-all">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
                <span>🛍️</span> পণ্য এডিটর (Product Editor)
              </h2>
              <p className="text-xs text-slate-500 hidden sm:block">
                এক ক্লিকে সকল মূল্য, বিবরণ, রঙ, সাইজ ও একাধিক ছবি সেভ করুন
              </p>
            </div>
            {isDirty ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 border border-amber-200 animate-pulse">
                <span>●</span> পেন্ডিং পরিবর্তন
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 border border-emerald-100">
                <span>✓</span> আপ-টু-ডেট
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 min-h-11 px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-sm shadow-md shadow-emerald-900/15 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? (
              <>
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <span>সেভ হচ্ছে...</span>
              </>
            ) : (
              <>
                <span>💾</span>
                <span>সকল পরিবর্তন একসাথে সেভ করুন</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Top Notification Banner */}
      {notification && (
        <div
          className={`rounded-2xl p-4 flex items-center justify-between gap-3 shadow-md border animate-fadeIn ${
            notification.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-red-50 text-red-900 border-red-200"
          }`}
        >
          <div className="flex items-center gap-2.5 font-medium text-sm">
            <span className="text-lg">{notification.type === "success" ? "🎉" : "⚠️"}</span>
            <span>{notification.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="rounded-lg p-1.5 hover:bg-black/5 text-slate-500 hover:text-slate-700 transition text-xs font-bold"
          >
            ✕
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1.9fr] items-start">
        {/* ── LEFT PANEL: Basic Product Details ─────────────────────────── */}
        <section className="bg-white rounded-3xl p-5 md:p-6 shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="text-xl">⚙️</span>
              <h3 className="text-lg font-bold text-slate-800">পণ্যের সাধারণ তথ্য</h3>
            </div>
            <span className="text-xs text-slate-400">মৌলিক সেটিংস</span>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">পণ্যের শিরোনাম</label>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setIsDirty(true);
                  setTitle(e.target.value);
                }}
                placeholder="যেমন: Premium Gown One Piece"
                className="admin-input"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">পণ্যের বিবরণ ও বৈশিষ্ট্য</label>
              <textarea
                value={description}
                onChange={(e) => {
                  setIsDirty(true);
                  setDescription(e.target.value);
                }}
                placeholder="বিবরণ লিখুন..."
                className="admin-input h-28 resize-y py-2.5"
              />
              <p className="text-[11px] text-slate-400 mt-1">প্রতি লাইনে একটি করে বৈশিষ্ট্য লিখলে ল্যান্ডিং পেজে সুন্দরভাবে দেখাবে।</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">মূল দাম (৳)</label>
                <input
                  type="number"
                  value={basePrice}
                  onChange={(e) => {
                    setIsDirty(true);
                    setBasePrice(Math.max(0, Number(e.target.value || 0)));
                  }}
                  placeholder="যেমন: 1850"
                  className="admin-input"
                  min="0"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ডিসকাউন্ট মান</label>
                <input
                  type="number"
                  value={discountValue}
                  onChange={(e) => {
                    setIsDirty(true);
                    setDiscountValue(Math.max(0, Number(e.target.value || 0)));
                  }}
                  placeholder="যেমন: 100 অথবা 10"
                  className="admin-input"
                  min="0"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ডিসকাউন্ট ধরন</label>
              <select
                value={discountType}
                onChange={(e) => {
                  setIsDirty(true);
                  setDiscountType(coerceDiscountType(e.target.value));
                }}
                className="admin-input"
              >
                <option value="none">কোনো ডিসকাউন্ট নেই</option>
                <option value="flat">টাকা ছাড় (যেমন: ৳100)</option>
                <option value="percent">শতাংশ ছাড় (যেমন: 10%)</option>
              </select>
            </div>

            {/* Price Preview Card */}
            <div className="rounded-2xl bg-emerald-50/60 p-4 border border-emerald-100 space-y-1.5">
              <p className="text-xs font-bold text-emerald-900">বিক্রয় মূল্য প্রিভিউ:</p>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-emerald-700">৳{Math.round(finalPrice).toLocaleString("en-US")}</span>
                {discountType !== "none" && discountValue > 0 && (
                  <>
                    <span className="text-xs text-slate-400 line-through">৳{basePrice.toLocaleString("en-US")}</span>
                    <span className="rounded-md bg-orange-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      -{percentOff}% ছাড়
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp নম্বর</label>
                <input
                  type="text"
                  value={whatsappNumber}
                  onChange={(e) => {
                    setIsDirty(true);
                    setWhatsappNumber(e.target.value);
                  }}
                  placeholder="019XXXXXXXX"
                  className="admin-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">কল নম্বর</label>
                <input
                  type="text"
                  value={callNumber}
                  onChange={(e) => {
                    setIsDirty(true);
                    setCallNumber(e.target.value);
                  }}
                  placeholder="019XXXXXXXX"
                  className="admin-input"
                />
              </div>
            </div>

            {/* Quick Test Links */}
            <div className="flex flex-wrap gap-2 pt-2">
              <a
                href={waDigits.length >= 8 ? `https://wa.me/${waDigits}` : "#"}
                target="_blank"
                rel="noreferrer"
                className={`min-h-10 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition flex items-center gap-1.5 ${
                  waDigits.length >= 8 ? "bg-[#25D366] hover:bg-[#20BD5A]" : "bg-slate-300 pointer-events-none"
                }`}
              >
                <span>💬</span> WhatsApp টেস্ট
              </a>
              <a
                href={callDigits.length >= 8 ? `tel:${callDigits}` : "#"}
                className={`min-h-10 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition flex items-center gap-1.5 ${
                  callDigits.length >= 8 ? "bg-slate-800 hover:bg-slate-900" : "bg-slate-300 pointer-events-none"
                }`}
              >
                <span>📞</span> Call টেস্ট
              </a>
            </div>
          </div>
        </section>

        {/* ── RIGHT PANEL: Variants & Multi-Image Gallery ────────────────── */}
        <section className="bg-white rounded-3xl p-5 md:p-6 shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="text-xl">🎨</span>
              <h3 className="text-lg font-bold text-slate-800">কালার ও সাইজ ভ্যারিয়েন্ট</h3>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-100">
              মোট কালার: {variants.length}টি
            </span>
          </div>

          <div className="bg-slate-50/80 rounded-2xl p-3.5 text-xs text-slate-600 border border-slate-100 space-y-1">
            <p className="font-semibold text-slate-700 flex items-center gap-1">
              <span>💡</span> টিপস ও নির্দেশনা:
            </p>
            <p>• ছবি মুছে ফেলা, আগে-পরে সাজানো (◀ / ▶) বা কভার ছবি করা সাথে সাথে (0ms) কাজ করে।</p>
            <p>• একসাথে একাধিক ছবি সিলেক্ট করতে <strong>"একাধিক ছবি আপলোড"</strong> বাটনে ক্লিক করুন।</p>
            <p>• সব পরিবর্তন করা শেষ হলে উপরের বা নিচের <strong>"💾 সকল পরিবর্তন একসাথে সেভ করুন"</strong> বাটনে চাপ দিন।</p>
          </div>

          {/* Variants List */}
          <div className="space-y-5 mt-4">
            {variants.map((variant, vIdx) => (
              <div
                key={variant.id}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-200"
              >
                {/* Variant Header */}
                <div className="bg-slate-50/80 px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-white">
                      {vIdx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        {variant.colorName || `ভ্যারিয়েন্ট #${vIdx + 1}`}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        ছবি: {variant.images.length}টি | সাইজ: {variant.sizesText || "নেই"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Reorder Variant */}
                    <button
                      type="button"
                      disabled={vIdx === 0}
                      onClick={() => handleMoveVariant(vIdx, "up")}
                      title="ভ্যারিয়েন্ট উপরে নিন"
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-white text-xs transition"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      disabled={vIdx === variants.length - 1}
                      onClick={() => handleMoveVariant(vIdx, "down")}
                      title="ভ্যারিয়েন্ট নিচে নিন"
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-white text-xs transition"
                    >
                      ▼
                    </button>

                    {/* Duplicate Variant */}
                    <button
                      type="button"
                      onClick={() => handleDuplicateVariant(vIdx)}
                      title="ভ্যারিয়েন্ট ডুপ্লিকেট/কপি করুন"
                      className="flex h-7 px-2.5 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition gap-1"
                    >
                      <span>📑</span> কপি
                    </button>

                    {/* Delete Variant */}
                    <button
                      type="button"
                      onClick={() => handleDeleteVariant(vIdx)}
                      title="ভ্যারিয়েন্ট মুছুন"
                      className="flex h-7 px-2.5 items-center justify-center rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 transition"
                    >
                      মুছুন
                    </button>
                  </div>
                </div>

                {/* Variant Body */}
                <div className="p-4 space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">রঙের নাম</label>
                      <input
                        type="text"
                        value={variant.colorName}
                        onChange={(e) => handleColorNameChange(vIdx, e.target.value)}
                        placeholder="যেমন: Navy Blue, Maroon"
                        className="admin-input"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        সাইজ তালিকা (কমা বা নতুন লাইন দিয়ে লিখুন)
                      </label>
                      <input
                        type="text"
                        value={variant.sizesText}
                        onChange={(e) => handleSizesChange(vIdx, e.target.value)}
                        placeholder="যেমন: M, L, XL, XXL"
                        className="admin-input"
                      />
                    </div>
                  </div>

                  {/* Multi-Image File Selector */}
                  <div className="rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/30 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                        <span>📸</span> নতুন ছবি যুক্ত করুন (একাধিক একসাথে সিলেক্ট করতে পারবেন)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        কম্পিউটার বা ফোন থেকে ১ বা একাধিক ছবি একসাথে বেছে নিন
                      </p>
                    </div>
                    <label className="shrink-0 cursor-pointer min-h-9 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs shadow-sm transition flex items-center gap-1.5">
                      <span>➕</span> ছবি সিলেক্ট করুন
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        onChange={(e) => {
                          handleAddImages(vIdx, e.target.files);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Image Grid with Instant 0ms Reordering & Deletion */}
                  {variant.images.length > 0 ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span className="flex items-center gap-1">
                          <span>🖼️</span> ছবির তালিকা ও ক্রম (১ম ছবি কভার ছবি):
                        </span>
                        <span className="text-[11px] font-normal text-slate-500">
                          মোট: {variant.images.length}টি ছবি
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {variant.images.map((img, imgIdx) => (
                          <div
                            key={img.id}
                            className={`group relative rounded-2xl border bg-white p-2 flex flex-col shadow-sm transition-all ${
                              imgIdx === 0 ? "border-teal-500 ring-2 ring-teal-500/20" : "border-slate-200 hover:border-slate-300"
                            }`}
                          >
                            {/* Image Preview */}
                            <div className="aspect-[4/5] overflow-hidden rounded-xl bg-slate-100 relative">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.type === "new" ? img.url : getDisplayImageUrl(img.url)}
                                alt={variant.colorName}
                                className="h-full w-full object-cover"
                              />
                              {imgIdx === 0 ? (
                                <span className="absolute top-2 left-2 rounded-lg bg-teal-600 px-2 py-0.5 text-[9px] font-bold text-white shadow-md">
                                  ⭐ কভার ছবি
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetCoverImage(vIdx, imgIdx)}
                                  title="এই ছবিকে কভার ছবি করুন"
                                  className="absolute top-2 left-2 rounded-lg bg-black/60 hover:bg-teal-600 px-2 py-0.5 text-[9px] font-semibold text-white shadow-md transition"
                                >
                                  কভার করুন
                                </button>
                              )}

                              {img.type === "new" && (
                                <span className="absolute bottom-2 left-2 rounded-lg bg-amber-500 px-1.5 py-0.5 text-[8px] font-bold text-white shadow-md">
                                  নতুন
                                </span>
                              )}
                            </div>

                            {/* Controls (◀, ▶, 🗑️) */}
                            <div className="mt-2 flex items-center justify-between gap-1">
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  disabled={imgIdx === 0}
                                  onClick={() => handleMoveImage(vIdx, imgIdx, "left")}
                                  title="আগে নিন"
                                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-slate-100 transition text-xs font-bold"
                                >
                                  ◀
                                </button>
                                <button
                                  type="button"
                                  disabled={imgIdx === variant.images.length - 1}
                                  onClick={() => handleMoveImage(vIdx, imgIdx, "right")}
                                  title="পরে নিন"
                                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-slate-100 transition text-xs font-bold"
                                >
                                  ▶
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleDeleteImage(vIdx, imgIdx)}
                                title="ছবি মুছুন"
                                className="flex h-7 px-2 items-center justify-center rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 transition"
                              >
                                মুছুন
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-5 text-center text-xs text-slate-400">
                      এখনো কোনো ছবি যুক্ত করা হয়নি। উপরের বাটনে ক্লিক করে ছবি আপলোড করুন।
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Add New Variant Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleAddVariant}
              className="w-full min-h-12 rounded-2xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50/80 text-emerald-700 font-bold text-sm transition duration-200 flex items-center justify-center gap-2"
            >
              <span>➕</span> নতুন কালার ভ্যারিয়েন্ট যোগ করুন
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Master Save Bar */}
      <div className="pt-4 flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="w-full sm:w-auto min-h-14 px-8 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-base shadow-lg shadow-emerald-900/20 transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
        >
          {isPending ? (
            <>
              <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              <span>সংরক্ষণ হচ্ছে...</span>
            </>
          ) : (
            <>
              <span className="text-xl">💾</span>
              <span>সকল পরিবর্তন একসাথে সেভ করুন</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
