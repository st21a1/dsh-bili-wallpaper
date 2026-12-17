/**
 * 锁住「媒体地址必须和页面同源」这条约束。
 *
 * ══ 事故（0.3.0 ~ 0.3.5，直播和普通视频一起不出画面）══
 *
 * 0.3.0 为了让进度条可拖动，把 /proxy 地址拼成了绝对的
 *   http://127.0.0.1:<port>/api/bili-wallpaper/proxy?…
 * 浏览器版页面源就是 http(s)，同源，没问题。
 *
 * 但 DSH 桌面版加载页面的协议是 dsh-app://app（Electron 自定义 scheme）：
 *   页面   dsh-app://app
 *   媒体   http://127.0.0.1:<port>/…
 * 这是跨源请求，Chromium 会给它打上
 *   sec-fetch-site: cross-site
 *
 * 而 @deepseek-ai/dsh-client-connection 的 isTrustedApiRequest()：
 *   const host = header(headers,'host'); ...
 *   if (header(request.headers,'sec-fetch-site') === 'cross-site') return false
 * 返回 false 后 authorize() 直接 deny 403 —— 这道校验发生在 auth 策略
 * **之前**，所以给路由加 auth:'anonymous' 也绕不过去（已实测：
 * 带 cookie 也是 403，只有 sec-fetch-site=same-origin 才 206）。
 *
 * <video> 于是拿到 403 → MEDIA_ERR_SRC_NOT_SUPPORTED → 画面和声音都没有。
 * 直播与普通视频都走 /proxy，所以两者一起坏 —— 正是用户报的现象。
 *
 * ══ 修法 ══
 * 客户端按页面协议选择地址：
 *   · 页面是 http(s)（浏览器版）→ 用绝对地址，Range 正常，进度条可拖
 *   · 页面不是 http(s)（桌面版）→ 退回相对路径 /api/…，
 *     落在 dsh-app://app/api/… 上，由桌面版 forwardWebRequest() 转发到
 *     Host 并注入登录 cookie；该转发保留 Range 与 206
 *     （只丢 content-length，保留 content-range / accept-ranges），
 *     所以桌面版的进度条依然能拖。
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const src = readFileSync(join(root, 'client.src.js'), 'utf8')
const bundle = readFileSync(join(root, 'client.js'), 'utf8')

let pass = 0
let fail = 0
const ok = (cond, msg) => {
  if (cond) {
    pass += 1
    console.log('  ✓ ' + msg)
  } else {
    fail += 1
    console.log('  ✗ ' + msg)
  }
}

console.log('媒体地址同源策略')

/* ── 源码层的结构约束 ── */
ok(/const resolveMediaUrl\s*=/.test(src), 'client.src.js 定义了 resolveMediaUrl()')

// 播放路径必须经过 resolveMediaUrl，不能再直接用 media.url
ok(!/hls\.loadSource\(media\.url\)/.test(src), 'hls.loadSource 不再直接用 media.url')
ok(!/video\.src = media\.url\b/.test(src), 'video.src 不再直接用 media.url')
ok(/hls\.loadSource\(resolveMediaUrl\(media\.url\)\)/.test(src), 'hls.loadSource 走 resolveMediaUrl')
ok(/video\.src = resolveMediaUrl\(media\.url\)/.test(src), 'video.src 走 resolveMediaUrl')

// 不能给 /proxy 加 auth 来绕栅栏（无效且会误导后人）
ok(!/\bauth\s*:\s*\(?\s*request\s*\)?\s*=>/.test(readFileSync(join(root, 'index.js'), 'utf8')), 'index.js 没有加无效的 auth 分流')

// 构建产物里必须已经包含新逻辑
ok(/resolveMediaUrl/.test(bundle), 'client.js 构建产物已包含 resolveMediaUrl')

/* ── 行为层：把实现的判定逻辑等价复现并断言 ── */
console.log('\n地址选择行为')

const make = (protocol) => {
  const window = { location: { protocol } }
  return (url) => {
    const raw = String(url || '')
    if (!raw) return raw
    if (/^https?:\/\//i.test(raw)) {
      try {
        const proto = String(window.location.protocol || '')
        if (proto === 'http:' || proto === 'https:') return raw
      } catch {
        /* 落到相对路径 */
      }
      const m = raw.match(/^https?:\/\/[^/]+(\/.*)$/i)
      return m ? m[1] : raw
    }
    return raw
  }
}

const ABS = 'http://127.0.0.1:49480/api/bili-wallpaper/proxy?k=video&u=abc&t=xyz'

// 浏览器版：http 页面 → 保持绝对地址
const httpSel = make('http:')
ok(httpSel(ABS) === ABS, 'http 页面 → 保持绝对 http:// 地址（Range/seek 正常）')

const httpsSel = make('https:')
ok(httpsSel(ABS) === ABS, 'https 页面 → 保持绝对 http:// 地址')

// 桌面版：dsh-app:// 页面 → 退成相对路径（同源，走桌面转发）
const deskSel = make('dsh-app:')
const rel = deskSel(ABS)
ok(rel === '/api/bili-wallpaper/proxy?k=video&u=abc&t=xyz', 'dsh-app 页面 → 转成相对路径 /api/…')
ok(!/^https?:/i.test(rel), 'dsh-app 页面不再产生跨源绝对地址')
ok(rel.startsWith('/api/bili-wallpaper/proxy'), '相对路径仍指向 /proxy（签名参数完整保留）')
ok(rel.includes('t=xyz') && rel.includes('u=abc'), '签名 u/t 参数未丢失')

// 空值与相对路径原样
ok(deskSel('') === '', '空地址原样返回')
ok(deskSel('/api/x') === '/api/x', '相对路径原样返回')

console.log('\n' + (fail === 0 ? '全部通过' : fail + ' 项失败'))
console.log(`  ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
