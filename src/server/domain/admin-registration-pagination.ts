export function paginateAdminRegistrationList<T>(
  items: T[],
  page: number,
  take: number,
): { total: number; items: T[] } {
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * take;
  return {
    total: items.length,
    items: items.slice(start, start + take),
  };
}

export function adminRegistrationsPageRange(params: {
  total: number;
  page: number;
  pageSize: number;
}): { start: number; end: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(params.total / params.pageSize) || 1);
  const safePage = Math.min(Math.max(1, params.page), totalPages);
  if (params.total === 0) {
    return { start: 0, end: 0, totalPages: 1 };
  }
  const start = (safePage - 1) * params.pageSize + 1;
  const end = Math.min(safePage * params.pageSize, params.total);
  return { start, end, totalPages };
}
