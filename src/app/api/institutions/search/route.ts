import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { formatInstitutionOption } from "@/server/domain/institutions";
import { filterSelectableInstitutions } from "@/server/domain/institution-normalization";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";
  const limit = Math.min(Number(searchParams.get("limit") ?? 30), 100);

  const institutions = await prisma.institution.findMany({
    where: {
      active: true,
      ...(query
        ? {
            OR: [
              { code: { contains: query, mode: "insensitive" } },
              { name: { contains: query, mode: "insensitive" } },
              { normalizedName: { contains: query.toLocaleLowerCase("vi"), mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ code: "asc" }],
    take: limit,
    select: { id: true, code: true, name: true },
  });

  return NextResponse.json({
    items: filterSelectableInstitutions(institutions).map((institution) => ({
      id: institution.id,
      code: institution.code,
      name: institution.name,
      label: formatInstitutionOption(institution.code, institution.name),
    })),
  });
}
