// CORS_ORIGIN nhận nhiều origin cách nhau bằng dấu phẩy. Khi bỏ trống, chỉ máy
// dev được mở cho Vite; production không mở cho origin nào.
export function resolveCorsOrigin(env: {
  CORS_ORIGIN?: string;
  NODE_ENV?: string;
}): string | string[] | false {
  const configured = (env.CORS_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (configured.includes('*')) return '*';
  if (configured.length > 0) return configured;
  return env.NODE_ENV === 'production'
    ? false
    : ['http://localhost:5173', 'http://127.0.0.1:5173'];
}
