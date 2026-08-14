import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { readProductData } from "@/lib/product-store";
import { UnifiedProductEditor } from "@/components/admin/unified-product-editor";

export default async function AdminProductPage() {
  const authed = await isAuthenticated();
  if (!authed) redirect("/admin/login");
  const product = await readProductData();

  return <UnifiedProductEditor initialProduct={product} />;
}
