import { withAdmin } from "../../../../lib/admin-api";
import { saveCatalogItem } from "../../../../lib/admin-catalog";

export async function POST(request: Request, context: RouteContext<"/api/admin/[resource]">) {
  return withAdmin(request, async () => {
    const { resource } = await context.params;
    return saveCatalogItem(request, resource);
  });
}
