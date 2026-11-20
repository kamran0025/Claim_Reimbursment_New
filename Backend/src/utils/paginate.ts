export interface PageParams {
  page?: number | undefined;
  pageSize?: number | undefined;
}

export function resolvePage(params: PageParams): {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
} {
  const page = params.page && params.page > 0 ? Math.floor(params.page) : 1;
  const pageSize =
    params.pageSize && params.pageSize > 0 ? Math.floor(params.pageSize) : 10;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}
