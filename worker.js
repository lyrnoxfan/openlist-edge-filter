// openlist-edge-filter: OpenList 前置过滤 Worker（F11/F12）
//
// OpenList 跑在 ccs-us docker 里，前面是 Cloudflare Tunnel，没有 nginx
// 可以挂过滤逻辑，所以在边缘做这两件事：
//
// F11: /api/public/settings 的响应里删掉 version / ocr_api /
//      allow_mounted / sso_* ——版本号会直接给出 Nday 匹配依据，
//      其余几项也是不需要公开的配置细节。前端把这些字段当可选值读，
//      删掉只会让对应 UI 显示默认值，不影响浏览文件。
// F12: /assets/ /static/ /images/ /streamer/ 下的目录请求一律 404。
//      上游 Go 的 http.FileServer 会对目录返回 HTML 文件列表，
//      只暴露构建产物文件名；文件本身的请求原样放行。
//
// 注意：Worker 内 fetch(request) 发往同一域名时不会再触发 Worker 路由，
// 会直接走到源站（Tunnel），不会循环。

const STRIP_KEYS = new Set(['version', 'ocr_api', 'allow_mounted']);
const STATIC_DIRS = ['assets', 'static', 'images', 'streamer'];

function isDirectoryRequest(pathname) {
  for (const dir of STATIC_DIRS) {
    if (pathname === `/${dir}` || pathname === `/${dir}/`) return true;
    if (pathname.startsWith(`/${dir}/`) && pathname.endsWith('/')) return true;
  }
  return false;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // F12: 目录列表直接 404，不向源站请求
    if (isDirectoryRequest(pathname)) {
      return new Response('Not Found', { status: 404 });
    }

    const response = await fetch(request);

    // F11: 只处理 /api/public/settings 的成功 JSON 响应
    if (pathname === '/api/public/settings' && response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        // 先克隆再解析：解析会消费 body，若直接对 response.json() 解析失败，
        // body 已不可用，无法再原样返回，违背“失败即放行”。
        const forParse = response.clone();
        try {
          const json = await forParse.json();
          if (json && json.data && typeof json.data === 'object') {
            for (const key of Object.keys(json.data)) {
              if (STRIP_KEYS.has(key) || key.startsWith('sso_')) {
                delete json.data[key];
              }
            }
          }
          const headers = new Headers(response.headers);
          // 重新序列化后 body 长度/校验值变化，旧的编码/长度/ETag 头失效
          headers.delete('content-encoding');
          headers.delete('content-length');
          headers.delete('etag');
          headers.set('content-type', 'application/json; charset=utf-8');
          return new Response(JSON.stringify(json), {
            status: response.status,
            headers,
          });
        } catch (e) {
          // 解析失败时原样返回原始响应（body 未被消费）
          return response;
        }
      }
    }

    return response;
  },
};
