// -----------------------------------------------------------------------
// THE ONE BOUNDARY.
//
// Every data access in this app goes through the modules re-exported here.
// They call the real backend over HTTP via the shared axios instance in
// `./http.ts` (base URL from `VITE_API_BASE_URL`, default
// http://localhost:8080; cookie auth via `withCredentials`). Endpoints are
// documented in Backend/API.md. Every function returns plain data and throws
// `ApiError` on failure, so `features/*`, `pages/*` and `hooks/*` never touch
// axios directly.
// -----------------------------------------------------------------------
export * as authApi from './authService';
export * as claimsApi from './claimsService';
export * as auditApi from './auditService';
export * as usersApi from './usersService';
export * as dashboardApi from './dashboardService';
export * as financeApi from './financeService';
export * as categoriesApi from './categoriesService';
export { ApiError, ErrorCode, toErrorBody } from './errors';
