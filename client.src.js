/**
 * dsh-bili-wallpaper —— 浏览器半端
 * ============================================================================
 * 自注册脚本（约定见官方装饰模板 / dsh-bili-scroll）：
 *     window.__ModuleLoader__.load({ id: '<包名>', factory(require) { ... } })
 *
 * 两件事：
 *   ① 在 body 后面挂两层：整屏视频层（z-index:-2）与遮罩层（z-index:-1），
 *      再把外壳（页面基色 / 侧栏填充 / 面板令牌）改成半透明，于是聊天窗口背后就是直播 / 视频。
 *   ② 在「设置」里加一页：开关、来源、清晰度、画面、扫码登录。
 *
 * Host 半端（index.js）负责解析地址、取流、代理媒体、存配置；
 * 页与层共用同一个 store，所以设置页一改，背景立刻跟着换。
 * ============================================================================
 */
window.__ModuleLoader__.load({
  id: 'dsh-bili-wallpaper',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const API = '/api/bili-wallpaper'
    const TAG = 'dsh-bili-wallpaper'
    const LAYER_ID = 'bw-layer'
    const SCRIM_ID = 'bw-scrim'
    const ACTIVE_ATTR = 'data-bw-wallpaper'

    /* ══ 文案 ══════════════════════════════════════════════════════════════ */
    const COPY = {
      zh: {
        nav: 'B站背景',
        title: 'B站动态背景',
        lead: '把 B 站直播间或视频放到聊天窗口背后。扫码登录自己的账号后能选到原画。',
        on: '开启背景',
        onHint: '关掉就恢复宿主原生外观，媒体也会停止加载。',
        source: '来源',
        sourceHint: '直播间链接 / 直播间号，或者视频链接 / BV 号 / av 号；b23.tv 短链也认。',
        sourcePlaceholder: 'https://live.bilibili.com/6   或   BV1xx411c7mD',
        apply: '使用这个来源',
        clear: '清除',
        quality: '清晰度',
        auto: '自动（能拿到的最好一档）',
        look: '画面',
        fit: '填充方式',
        fitCover: '铺满（裁边）',
        fitContain: '完整（留边）',
        blur: '背景模糊',
        scrim: '压暗遮罩',
        surface: '面板不透明度',
        mute: '静音',
        volume: '音量',
        rate: '播放速度',
        pauseHidden: '切到后台时暂停',
        playback: '播放',
        endAction: '播完之后',
        endLoop: '重头循环（同一P）',
        endNext: '播下一P，最后一P停住',
        endStop: '停在最后一帧',
        endHide: '关闭背景',
        resume: '记住进度',
        resumeHint: '再打开同一个视频时，从上次的位置继续（同一P）。',
        progress: '进度',
        jump: '跳到',
        nextPart: '下一P',
        prevPart: '上一P',
        part: '分P',
        ended: '播完了',
        resumedAt: '已从上次位置继续',
        account: '账号',
        loggedIn: '已登录',
        loggedOut: '未登录',
        login: '扫码登录',
        logout: '退出登录',
        scanning: '手机 B站 → 我的 → 扫一扫；确认时选「记住我」那种长期登录。',
        waiting: '等你扫码…',
        scanned: '扫到了，在手机上点确认',
        expired: '二维码过期了，重新点「扫码登录」',
        needLogin: '不登录也能放，但直播通常只给到「超清」；登录后可选原画。',
        conflict: '检测到「壁纸引擎」也在画背景层 —— 两层都是整屏的，建议只开一个（把另一个关掉或清空它的壁纸）。',
        audioBlocked: '浏览器拦住了带声音的自动播放，现在是静音在放。点一下打开声音。',
        soundOn: '打开声音',
        none: '还没有来源：粘一个直播或视频地址试试。',
        live: '直播',
        video: '视频',
        offline: '没开播',
        retry: '刷新',
        loading: '解析中…',
        saved: '已保存',
        error: '出错',
      },
      en: {
        nav: 'Bilibili BG',
        title: 'Bilibili Wallpaper',
        lead: 'Play a Bilibili live room or video behind the chat. Scan-login with your own account to unlock the original tier.',
        on: 'Enable background',
        onHint: 'Turning this off restores the stock look and stops loading media.',
        source: 'Source',
        sourceHint: 'A live-room link or room id, or a video link / BV id / av id; b23.tv short links work too.',
        sourcePlaceholder: 'https://live.bilibili.com/6   or   BV1xx411c7mD',
        apply: 'Use this source',
        clear: 'Clear',
        quality: 'Quality',
        auto: 'Auto (best available)',
        look: 'Picture',
        fit: 'Fit',
        fitCover: 'Cover (crop)',
        fitContain: 'Contain (letterbox)',
        blur: 'Background blur',
        scrim: 'Darkening scrim',
        surface: 'Panel opacity',
        mute: 'Mute',
        volume: 'Volume',
        rate: 'Playback rate',
        pauseHidden: 'Pause when hidden',
        playback: 'Playback',
        endAction: 'When it ends',
        endLoop: 'Loop this part',
        endNext: 'Next part; stop at the last one',
        endStop: 'Stop on the last frame',
        endHide: 'Turn the background off',
        resume: 'Remember position',
        resumeHint: 'Reopening the same video continues from where you left off (same part).',
        progress: 'Position',
        jump: 'Jump to',
        nextPart: 'Next part',
        prevPart: 'Previous part',
        part: 'Part',
        ended: 'Finished',
        resumedAt: 'Resumed from last position',
        account: 'Account',
        loggedIn: 'Signed in',
        loggedOut: 'Not signed in',
        login: 'Scan to sign in',
        logout: 'Sign out',
        scanning: 'Bilibili app → Me → Scan. Choose the long-lived "remember me" option when confirming.',
        waiting: 'Waiting for the scan…',
        scanned: 'Scanned — confirm on your phone',
        expired: 'The QR code expired; press "Scan to sign in" again',
        needLogin: 'Playback works signed out, but live is usually limited to "Ultra HD"; signing in unlocks the original tier.',
        conflict: 'Wallpaper Engine is also drawing a background layer; both are full-screen, so keep only one of them on.',
        audioBlocked: 'The browser blocked autoplay with sound, so it is playing muted. Click to turn the sound on.',
        soundOn: 'Turn sound on',
        none: 'No source yet — paste a live-room or video URL.',
        live: 'Live',
        video: 'Video',
        offline: 'Offline',
        retry: 'Refresh',
        loading: 'Resolving…',
        saved: 'Saved',
        error: 'Error',
      },
    }

    /* ══ 样式 ══════════════════════════════════════════════════════════════ */

    const CSS = `
/* ── 媒体层：整屏，压在最底 ── */
#${LAYER_ID} {
  position: fixed; inset: 0; z-index: -2; overflow: hidden; pointer-events: none;
  opacity: 0; transition: opacity .5s ease; background: transparent;
  -webkit-app-region: initial !important;
}
#${LAYER_ID}[data-on] { opacity: 1; }
#${LAYER_ID} > video, #${LAYER_ID} > img.bw-poster {
  position: absolute; inset: 0; width: 100%; height: 100%; display: block;
  object-fit: cover; background: #05070b;
}
#${LAYER_ID}[data-fit="contain"] > video,
#${LAYER_ID}[data-fit="contain"] > img.bw-poster { object-fit: contain; }
#${LAYER_ID} > video {
  filter: blur(var(--bw-blur, 0px));
  transform: scale(var(--bw-blur-scale, 1));
}
#${LAYER_ID} > img.bw-poster {
  filter: blur(var(--bw-blur, 0px)) brightness(.65);
  transition: opacity .6s ease;
}

/* ── 遮罩：压在媒体上、UI 下 ── */
#${SCRIM_ID} {
  position: fixed; inset: 0; z-index: -1; pointer-events: none;
  background: rgba(0, 0, 0, var(--bw-scrim, .45));
  -webkit-app-region: initial !important;
}

/* ── 外壳让开：令牌换半透明面板色，外层框架透明 ──
   （只覆盖宿主自己声明的别名词，不碰第三方插件子树）
   ⚠️ 选择器要够重：暗色主题下宿主与「壁纸引擎」都会写
   body[data-ds-dark-theme]（0,1,1）甚至 body[data-ds-dark-theme][data-we-glass-page]（0,2,1），
   只写 body[data-bw-wallpaper]（0,1,1）会在样式表顺序上输掉 ⇒ 面板又变回实心。
   下面一律叠到 (0,2,1) 以上，并保留 !important 兜住内联/后置样式。 */
body[${ACTIVE_ATTR}],
body[data-ds-dark-theme][${ACTIVE_ATTR}] {
  /* !important：宿主的主题调色板 / 壁纸引擎的玻璃页面规则都是后挂的插件样式表，
     光靠选择器顺序赢不了，令牌必须显式压住 */
  --dsw-alias-bg-base: transparent !important;
  --dsw-specific-sidebar-fill: transparent !important;
  --dsw-alias-bg-layer-1: rgba(var(--bw-surface-rgb, 13, 21, 36), var(--bw-surface-alpha, .72)) !important;
  --dsw-alias-bg-layer-2: rgba(var(--bw-surface-rgb, 13, 21, 36), var(--bw-surface-alpha, .72)) !important;
  --dsw-alias-bg-layer-3: rgba(var(--bw-surface-rgb, 13, 21, 36), calc(var(--bw-surface-alpha, .72) + .12)) !important;
  --dsw-alias-bg-overlay: rgba(var(--bw-surface-rgb, 13, 21, 36), calc(var(--bw-surface-alpha, .72) + .12)) !important;
  --dsw-alias-bg-module-platform: rgba(var(--bw-surface-rgb, 13, 21, 36), var(--bw-surface-alpha, .72)) !important;
  --dsw-alias-bg-multi-select: rgba(var(--bw-surface-rgb, 13, 21, 36), var(--bw-surface-alpha, .72)) !important;
  --dsw-alias-button-elevated-fill: rgba(var(--bw-surface-rgb, 13, 21, 36), calc(var(--bw-surface-alpha, .72) + .1)) !important;
  --dsw-alias-button-tool-bar-fill: rgba(var(--bw-surface-rgb, 13, 21, 36), var(--bw-surface-alpha, .72)) !important;
  --dsw-alias-button-floating-fill: rgba(var(--bw-surface-rgb, 13, 21, 36), calc(var(--bw-surface-alpha, .72) + .08)) !important;
  background-color: transparent;
}
body[${ACTIVE_ATTR}] > #root,
body[${ACTIVE_ATTR}] > #root > [class*="_frame"],
body[${ACTIVE_ATTR}] > #root > [class*="_frame"] > [class*="_root"],
body[data-ds-dark-theme][${ACTIVE_ATTR}] > #root,
body[data-ds-dark-theme][${ACTIVE_ATTR}] > #root > [class*="_frame"],
body[data-ds-dark-theme][${ACTIVE_ATTR}] > #root > [class*="_frame"] > [class*="_root"],
body[${ACTIVE_ATTR}] .dshDesktopFrame { background-color: transparent !important; }

/* ── 设置页 ──
   强调色不跟宿主的 --dsw-alias-brand-primary 走：实测这个令牌在玻璃主题下
   解析成 #f9fafb（白色），滑条已填充段、开关开启态、按钮都会变成白色，
   与深色玻璃面板（rgba(13,21,36,.72)）几乎同色 —— 看着像"没渲染"。
   这里用自己的一组高对比度颜色，保证在透明面板上也看得清。 */
body {
  --bw-accent: #4f8cff;
  --bw-accent-soft: rgba(79, 140, 255, .55);
  --bw-track: rgba(255, 255, 255, .22);
  --bw-track-off: rgba(255, 255, 255, .16);
}
[data-bw-page] { display: flex; flex-direction: column; gap: 18px; padding: 2px 2px 10px; max-width: 680px; }
[data-bw-h1] { font-size: 15px; font-weight: 600; color: var(--dsw-alias-label-primary, inherit); }
[data-bw-lead] { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary, inherit); margin: 0; }
[data-bw-sec] { display: flex; flex-direction: column; gap: 9px; }
[data-bw-h] { font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase;
  color: var(--dsw-alias-label-tertiary, rgba(128,128,128,.9)); }
[data-bw-row] { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
[data-bw-label] { font-size: 13px; color: var(--dsw-alias-label-primary, inherit); }
[data-bw-note] { font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary, rgba(128,128,128,.9)); }
[data-bw-card] { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08));
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2)); }
[data-bw-input], [data-bw-select] {
  box-sizing: border-box; padding: 7px 9px; border-radius: 8px; font-size: 12px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.24));
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,.1));
  color: var(--dsw-alias-label-primary, inherit); font-family: inherit;
}
[data-bw-input] { flex: 1; min-width: 0; }
[data-bw-select] { min-width: 168px; }
[data-bw-input]:focus, [data-bw-select]:focus { outline: none; border-color: var(--bw-accent, #4f8cff); box-shadow: 0 0 0 2px var(--bw-accent-soft, rgba(79,140,255,.35)); }
[data-bw-btn] {
  padding: 7px 12px; border-radius: 8px; font-size: 12px; cursor: pointer; font-family: inherit; white-space: nowrap;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.24));
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,.12));
  color: var(--dsw-alias-label-primary, inherit);
}
[data-bw-btn]:hover:not([disabled]) { background: var(--dsw-alias-bg-layer-3, rgba(128,128,128,.22)); }
/* 主按钮：用自定义强调色。若跟宿主 brand 走，玻璃主题下是白底白字，按钮整个消失。 */
[data-bw-btn][data-primary] {
  background: var(--bw-accent, #4f8cff); border-color: transparent;
  color: #fff; font-weight: 500;
}
[data-bw-btn][data-primary]:hover:not([disabled]) { background: #6b9dff; }
[data-bw-btn][disabled] { opacity: .5; cursor: default; }
/*
 * 开关：关闭态不能只用 42% 的灰 —— 叠在深色玻璃上等于隐形。
 * 用两层：底色给一层可见的浅灰，再加白色描边把轮廓勾出来。
 */
[data-bw-sw] {
  flex: none; width: 38px; height: 22px; border-radius: 11px; cursor: pointer; position: relative;
  padding: 0; background: var(--bw-track-off, rgba(255,255,255,.16));
  border: 1px solid rgba(255,255,255,.38);
  transition: background .15s, border-color .15s;
}
[data-bw-sw][data-on] { background: var(--bw-accent, #4f8cff); border-color: var(--bw-accent, #4f8cff); }
[data-bw-sw] i {
  position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
  background: #fff; display: block; transition: left .15s;
  box-shadow: 0 1px 3px rgba(0,0,0,.45);
}
[data-bw-sw][data-on] i { left: 18px; }

/*
 * 滑条：accent-color 只影响"已填充段 + 拇指"，未填充轨道是浏览器默认样式，
 * 在透明背景上不可见。这里显式画轨道和内层填充，两种引擎都覆盖。
 */
[data-bw-slider] {
  flex: 1; min-width: 120px; height: 18px; margin: 0; cursor: pointer;
  -webkit-appearance: none; appearance: none;
  background: transparent;
}
[data-bw-slider]::-webkit-slider-runnable-track {
  height: 5px; border-radius: 3px;
  background: var(--bw-track, rgba(255,255,255,.22));
  border: 1px solid rgba(255,255,255,.12);
}
[data-bw-slider]::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none;
  width: 14px; height: 14px; border-radius: 50%; margin-top: -5px;
  background: var(--bw-accent, #4f8cff);
  border: 2px solid #fff;
  box-shadow: 0 1px 4px rgba(0,0,0,.5);
  transition: transform .12s;
}
[data-bw-slider]:active::-webkit-slider-thumb { transform: scale(1.15); }
[data-bw-slider]::-moz-range-track {
  height: 5px; border-radius: 3px;
  background: var(--bw-track, rgba(255,255,255,.22));
  border: 1px solid rgba(255,255,255,.12);
}
[data-bw-slider]::-moz-range-thumb {
  width: 14px; height: 14px; border-radius: 50%;
  background: var(--bw-accent, #4f8cff);
  border: 2px solid #fff;
  box-shadow: 0 1px 4px rgba(0,0,0,.5);
}
[data-bw-slider]:focus-visible { outline: 2px solid var(--bw-accent-soft); outline-offset: 3px; border-radius: 3px; }
[data-bw-val] { font-size: 11px; min-width: 44px; text-align: right; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary, inherit); }
[data-bw-msg] { font-size: 11px; line-height: 17px; padding: 7px 9px; border-radius: 8px; word-break: break-word;
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,.12));
  color: var(--dsw-alias-label-secondary, inherit); }
[data-bw-msg][data-tone="good"] { color: var(--dsw-alias-state-success-primary, #22c55e); }
[data-bw-msg][data-tone="warn"] { color: var(--dsw-alias-state-warn-primary, #f59e0b); }
[data-bw-msg][data-tone="bad"] { color: var(--dsw-alias-state-error-primary, #ef4444); }
[data-bw-audiobar] { display: flex; align-items: center; gap: 10px; }
[data-bw-qr] { display: flex; gap: 14px; align-items: flex-start; flex-wrap: wrap; }
[data-bw-qr] img { width: 148px; height: 148px; border-radius: 8px; background: #fff; padding: 6px; display: block; }
[data-bw-avatar] { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; background: rgba(128,128,128,.2); }
[data-bw-meta] { display: flex; gap: 12px; align-items: flex-start; }
[data-bw-thumb] { width: 132px; aspect-ratio: 16/9; border-radius: 8px; object-fit: cover; flex: none;
  background: rgba(128,128,128,.16); }
[data-bw-kv] { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
[data-bw-strong] { font-size: 13px; line-height: 18px; font-weight: 600; word-break: break-word;
  color: var(--dsw-alias-label-primary, inherit); }
[data-bw-tag] { font-size: 10px; padding: 1px 6px; border-radius: 999px; margin-right: 5px; vertical-align: middle;
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.3));
  color: var(--dsw-alias-label-tertiary, inherit); }
    `

    /* ══ 小工具 ════════════════════════════════════════════════════════════ */

    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
    const pct = (v) => Math.round(Number(v) * 100) + '%'

    /** 进度存储的键：按视频 + 分P 区分，单P视频与多P视频互不干扰 */
    const progressKey = (media) => {
      if (!media || media.kind !== 'video' || !media.bvid) return ''
      const p = Number(media.page) || 1
      return p > 1 ? `video:${media.bvid}:p${p}` : `video:${media.bvid}`
    }

    /** 秒数 → mm:ss / h:mm:ss */
    const hms = (sec) => {
      const s = Math.max(0, Math.floor(Number(sec) || 0))
      const h = Math.floor(s / 3600)
      const m = Math.floor((s % 3600) / 60)
      const ss = String(s % 60).padStart(2, '0')
      return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
    }

    const DEFAULT_CFG = {
      enabled: false,
      source: '',
      quality: 0,
      fit: 'cover',
      blur: 0,
      scrim: 0.45,
      surface: 0.72,
      // 默认出声：背景也是画面的一部分，静音应该是用户主动选的，不该是出厂状态
      muted: false,
      volume: 0.6,
      playbackRate: 1,
      pauseOnHidden: true,
      page: 1,
      endAction: 'next',
      resume: true,
    }

    async function api(path, options) {
      const res = await fetch(API + path, {
        credentials: 'same-origin',
        ...options,
        headers: options && options.body ? { 'content-type': 'application/json' } : undefined,
      })
      let body = {}
      try {
        body = await res.json()
      } catch {
        /* 空体 */
      }
      if (!res.ok) throw new Error(body && body.error ? body.error : 'HTTP ' + res.status)
      return body
    }

    /* hls.js：直播的 m3u8 用它放（构建期内联在下面） */
    const HlsCtor = (() => {
      const root = typeof globalThis !== 'undefined' ? globalThis : window
      const prev = root.Hls
      let lib = null
      try {
        /*__HLS_INLINE__*/
        lib = root.Hls || null
      } catch (err) {
        console.error('[bili-wallpaper] hls.js 初始化失败：', err)
      }
      try {
        if (prev === undefined) delete root.Hls
        else root.Hls = prev
      } catch {
        /* 删不掉也无所谓 */
      }
      return lib
    })()

    /*
     * 媒体地址必须和页面**同源**，否则会被 DSH 的信任栅栏挡掉。
     *
     * 历史：0.3.0 为了让进度条可拖动，把 /proxy 地址拼成了绝对
     * http://127.0.0.1:<port>/api/…（相对路径在非 http(s) scheme 下
     * 拿不到 Range，seekable 恒为 [0,0]）。这在浏览器版没问题，
     * 但桌面版的页面源是 dsh-app://app：
     *   dsh-app://app  →  http://127.0.0.1:<port>  是跨源请求，
     *   Chromium 会带上 sec-fetch-site: cross-site，
     *   而 DSH 的 isTrustedApiRequest() 在授权**之前**就直接
     *   `if (sec-fetch-site === 'cross-site') return false`，
     *   于是 <video> 拿到 403 forbidden，画面和声音都不出来。
     *   （直播和普通视频都走 /proxy，所以一起坏。）
     *
     * 修法：在桌面版（页面不是 http(s)）下拉回相对路径，让它落在
     * dsh-app://app/api/… 上，由桌面版的 forwardWebRequest() 转发到
     * Host 并自动注入登录 cookie。该转发会保留 Range 请求头与 206
     * 状态码（只丢弃 content-length，保留 content-range /
     * accept-ranges），所以进度条依然可以拖动。
     * 浏览器版（页面就是 http(s)）继续用绝对地址。
     */
    const resolveMediaUrl = (url) => {
      const raw = String(url || '')
      if (!raw) return raw
      // 绝对 http(s)：只有页面自己也是 http(s) 时才直接用
      if (/^https?:\/\//i.test(raw)) {
        try {
          const proto = String(window.location.protocol || '')
          if (proto === 'http:' || proto === 'https:') return raw
        } catch {
          /* 落到相对路径 */
        }
        // 桌面版：把 http://127.0.0.1:<port> 前缀换成相对路径
        const m = raw.match(/^https?:\/\/[^/]+(\/.*)$/i)
        return m ? m[1] : raw
      }
      return raw
    }

    function createLayer() {
      let layer = null
      let scrim = null
      let video = null
      let poster = null
      let hls = null
      let yielded = []
      let htmlBg = null
      let htmlFilter = null
      let disposed = false
      let resumeOnGesture = null
      let lastMedia = null
      let lastCfg = null
      let onFatal = null
      let onBlocked = null
      let onEnded = null
      let onProgress = null
      let onResumed = null
      let onSeekedCb = null

      const ready = () => document.body && document.documentElement

      const ensureNodes = () => {
        if (disposed || !ready()) return false
        if (!layer || !layer.isConnected) {
          layer = document.getElementById(LAYER_ID)
          if (!layer) {
            layer = document.createElement('div')
            layer.id = LAYER_ID
            layer.setAttribute('aria-hidden', 'true')
            document.body.appendChild(layer)
          }
        }
        if (!scrim || !scrim.isConnected) {
          scrim = document.getElementById(SCRIM_ID)
          if (!scrim) {
            scrim = document.createElement('div')
            scrim.id = SCRIM_ID
            scrim.setAttribute('aria-hidden', 'true')
            document.body.appendChild(scrim)
          }
        }
        return true
      }

      const teardownVideo = () => {
        if (hls) {
          try {
            hls.destroy()
          } catch {
            /* ignore */
          }
          hls = null
        }
        if (video) {
          try {
            video.pause()
            video.removeAttribute('src')
            video.load()
          } catch {
            /* ignore */
          }
          video.remove()
          video = null
        }
        if (poster) {
          poster.remove()
          poster = null
        }
      }

      /** 外壳让开：把根节点与框架的实心底色改成透明，并给 <html> 一个深底 */
      const yieldShell = () => {
        if (yielded.length || !ready()) return
        const html = document.documentElement
        htmlBg = [html.style.getPropertyValue('background-color'), html.style.getPropertyPriority('background-color')]
        html.style.setProperty('background-color', '#05070b', 'important')

        const targets = []
        const root = document.getElementById('root')
        if (root) {
          targets.push(root)
          let el = root.firstElementChild
          for (let depth = 0; depth < 2 && el; depth++) {
            targets.push(el)
            el = el.firstElementChild
          }
        }
        for (const el of targets) {
          yielded.push([
            el,
            el.style.getPropertyValue('background-color'),
            el.style.getPropertyPriority('background-color'),
          ])
          el.style.setProperty('background-color', 'transparent', 'important')
        }
      }

      const restoreShell = () => {
        if (htmlBg) {
          const html = document.documentElement
          if (htmlBg[0]) html.style.setProperty('background-color', htmlBg[0], htmlBg[1])
          else html.style.removeProperty('background-color')
          htmlBg = null
        }
        for (const [el, value, priority] of yielded.reverse()) {
          if (value) el.style.setProperty('background-color', value, priority)
          else el.style.removeProperty('background-color')
        }
        yielded = []
      }

      const isDark = () => document.body && document.body.hasAttribute('data-ds-dark-theme')

      const syncBodyVars = (cfg) => {
        const body = document.body
        if (!body) return
        if (!cfg.enabled) {
          body.removeAttribute(ACTIVE_ATTR)
          return
        }
        body.setAttribute(ACTIVE_ATTR, 'on')
        body.style.setProperty('--bw-surface-rgb', isDark() ? '13, 21, 36' : '255, 255, 255')
        body.style.setProperty('--bw-surface-alpha', String(cfg.surface))
        body.style.setProperty('--bw-scrim', String(cfg.scrim))
      }

      const applyLook = (cfg) => {
        lastCfg = cfg
        if (!ensureNodes()) return
        syncBodyVars(cfg)
        layer.dataset.fit = cfg.fit
        layer.style.setProperty('--bw-blur', cfg.blur + 'px')
        layer.style.setProperty('--bw-blur-scale', String(1 + cfg.blur * 0.004))
        scrim.style.setProperty('--bw-scrim', String(cfg.scrim))
        if (cfg.enabled) yieldShell()
        else restoreShell()
        if (video) {
          video.muted = Boolean(cfg.muted)
          try {
            video.volume = clamp(cfg.volume, 0, 1)
          } catch {
            /* ignore */
          }
          video.playbackRate = clamp(cfg.playbackRate || 1, 0.25, 4)
        }
      }

      const tryPlay = () => {
        if (!video) return
        const p = video.play()
        if (p && typeof p.catch === 'function') {
          p.catch((err) => {
            if (!err || err.name !== 'NotAllowedError') return
            // 有声自动播放被拦（浏览器策略）：先静音放起来，但**明确告诉用户**，
            // 下一次点击就把声音还回去 —— 不能让它悄悄变成静音。
            if (!video.muted) {
              video.muted = true
              if (typeof onBlocked === 'function') onBlocked()
              const q = video.play()
              if (q && q.catch) q.catch(() => {})
            }
            if (!resumeOnGesture) {
              resumeOnGesture = () => {
                resumeOnGesture = null
                if (video && lastCfg && !lastCfg.muted) {
                  video.muted = false
                  tryPlay()
                }
              }
              window.addEventListener('pointerdown', resumeOnGesture, { once: true, capture: true })
            }
          })
        }
      }

      const showPoster = (media) => {
        if (poster) {
          poster.remove()
          poster = null
        }
        if (!media || !media.cover) return
        poster = document.createElement('img')
        poster.className = 'bw-poster'
        poster.alt = ''
        poster.referrerPolicy = 'no-referrer'
        poster.src = media.cover
        poster.onerror = () => {
          if (poster) poster.remove()
          poster = null
        }
        layer.insertBefore(poster, layer.firstChild)
      }

      const showVideo = (media, cfg) => {
        teardownVideo()
        if (!ensureNodes()) return
        showPoster(media)
        video = document.createElement('video')
        video.setAttribute('playsinline', '')
        video.setAttribute('webkit-playsinline', '')
        video.autoplay = true
        // 不再无条件 loop：播完之后做什么由 cfg.endAction 决定（见 handleEnded）
        video.loop = media.kind === 'video' && cfg.endAction === 'loop'
        video.muted = Boolean(cfg.muted)
        try {
          video.volume = clamp(cfg.volume, 0, 1)
        } catch {
          /* ignore */
        }
        video.playbackRate = clamp(cfg.playbackRate || 1, 0.25, 4)
        video.addEventListener('playing', () => {
          if (layer) layer.dataset.on = 'on'
          if (poster) {
            poster.style.opacity = '0'
            window.setTimeout(() => {
              if (poster) poster.remove()
              poster = null
            }, 650)
          }
        })
        video.addEventListener('error', () => {
          if (layer) delete layer.dataset.on
        })
        // 播完：交给外部决定（下一P / 停住 / 关背景）
        video.addEventListener('ended', () => {
          if (video) video.dataset.ended = '1'
          if (typeof onEnded === 'function') onEnded()
        })
        // seek 生效：把真实位置回报给 store（UI 靠它清掉 __seek，避免滑块弹回）
        video.addEventListener('seeked', () => {
          if (!video) return
          if (typeof onSeekedCb === 'function') {
            onSeekedCb({
              at: video.currentTime || 0,
              duration: Number.isFinite(video.duration) ? video.duration : 0,
              paused: video.paused,
              ended: video.ended,
            })
          }
        })
        // 进度回写：节流到 3 秒一次，暂停 / 关闭时立即写
        let lastReport = 0
        const report = (force) => {
          if (!video || !lastReport) return
          const now = Date.now()
          if (!force && now - lastReport < 3000) return
          lastReport = now
          if (typeof onProgress === 'function') {
            // 带上「这条 video 属于哪一路 media」：切P 后旧 video 仍可能触发
            // pause / timeupdate，store 会拿这个身份比对，不匹配就丢弃，
            // 否则旧P 的位置会被写进新P 的进度记录。
            onProgress({
              at: video.currentTime,
              duration: Number.isFinite(video.duration) ? video.duration : 0,
              mediaUrl: media.url,
              page: media.page,
              bvid: media.bvid,
            })
          }
        }
        video.addEventListener('playing', () => {
          lastReport = Date.now()
        })
        video.addEventListener('timeupdate', () => report(false))
        video.addEventListener('pause', () => report(true))
        layer.appendChild(video)

        if (media.live && HlsCtor && HlsCtor.isSupported && HlsCtor.isSupported()) {
          hls = new HlsCtor({
            lowLatencyMode: false,
            liveSyncDurationCount: 3,
            maxBufferLength: 30,
            backBufferLength: 30,
            // 主线程解码：这个包是以自注册脚本动态加载的，省掉 blob worker 那一层不确定性
            enableWorker: false,
          })
          hls.on(HlsCtor.Events.ERROR, (_evt, data) => {
            if (!data || !data.fatal) return
            if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR) {
              try {
                hls.startLoad()
                return
              } catch {
                /* 落到重建 */
              }
            } else if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR) {
              try {
                hls.recoverMediaError()
                return
              } catch {
                /* 落到重建 */
              }
            }
            try {
              hls.destroy()
            } catch {
              /* ignore */
            }
            hls = null
            if (layer) delete layer.dataset.on
            showPoster(media)
            // 直播地址有有效期（≈几分钟到几十分钟）：挂了就让 Host 重新解析一次
            if (typeof onFatal === 'function') onFatal()
          })
          hls.loadSource(resolveMediaUrl(media.url))
          hls.attachMedia(video)
        } else {
          video.src = resolveMediaUrl(media.url)
        }

        // 续播：元数据就绪后跳到上次的位置（同一P）。
        // 太靠末尾（剩不到 15 秒或 2%）就不跳了，否则一打开就"播完"了。
        const resumeAt = Number(cfg.__resumeAt) || 0
        if (resumeAt > 0 && media.kind === 'video') {
          const seekOnce = () => {
            if (!video) return
            const dur = Number.isFinite(video.duration) ? video.duration : 0
            if (!dur) return
            const nearEnd = dur - resumeAt < Math.max(15, dur * 0.02)
            if (resumeAt < dur && !nearEnd) {
              try {
                video.currentTime = resumeAt
                if (typeof onResumed === 'function') onResumed(resumeAt)
              } catch {
                /* 忽略 */
              }
            }
          }
          video.addEventListener('loadedmetadata', seekOnce, { once: true })
        }
        tryPlay()
      }

      return {
        get video() {
          return video
        },
        /** 直播地址失效时回调（store 用它触发一次重新解析） */
        onFatal(fn) {
          onFatal = fn
        },
        /** 有声自动播放被浏览器拦下、临时退到静音时回调 */
        onBlocked(fn) {
          onBlocked = fn
        },
        /** 立刻重试带声音播放（用户点了「打开声音」） */
        unmute() {
          if (!video) return
          video.muted = false
          tryPlay()
        },
        /** 播完时回调 */
        onEnded(fn) {
          onEnded = fn
        },
        /** 播放进度回调（已节流） */
        onProgress(fn) {
          onProgress = fn
        },
        /** 从上次位置继续时回调，用于给用户一个提示 */
        onResumed(fn) {
          onResumed = fn
        },
        /** seek 生效（video 触发 seeked）时回调 */
        onSeeked(fn) {
          onSeekedCb = fn
        },
        /* ── 下面几个是给 UI 用的远程控制 ── */
        seek(seconds) {
          if (!video) return false
          const dur = Number.isFinite(video.duration) ? video.duration : 0
          const at = Math.max(0, Math.min(Number(seconds) || 0, dur || Number(seconds) || 0))
          try {
            video.currentTime = at
            return true
          } catch {
            return false
          }
        },
        getPosition() {
          if (!video) return null
          return {
            at: video.currentTime || 0,
            duration: Number.isFinite(video.duration) ? video.duration : 0,
            paused: video.paused,
            ended: video.ended,
          }
        },
        pause() {
          if (!video) return
          try {
            video.pause()
          } catch {
            /* ignore */
          }
        },
        play() {
          tryPlay()
        },
        /** cfg 变了就整体对齐；media 变了就换源 */
        apply(cfg, media, opts) {
          if (disposed) return
          applyLook(cfg)
          if (!cfg.enabled) {
            if (layer) delete layer.dataset.on
            teardownVideo()
            lastMedia = null
            return
          }
          const reload = Boolean(opts && opts.reload)
          const sameUrl = lastMedia && media && lastMedia.url && lastMedia.url === media.url
          lastMedia = media
          if (!media) {
            teardownVideo()
            if (layer) delete layer.dataset.on
            return
          }
          if (reload || !sameUrl) showVideo(media, cfg)
        },
        setVisible(visible) {
          if (!video) return
          if (visible) tryPlay()
          else {
            try {
              video.pause()
            } catch {
              /* ignore */
            }
          }
        },
        dispose() {
          disposed = true
          teardownVideo()
          if (resumeOnGesture) {
            window.removeEventListener('pointerdown', resumeOnGesture, true)
            resumeOnGesture = null
          }
          restoreShell()
          if (document.body) {
            document.body.removeAttribute(ACTIVE_ATTR)
            for (const key of ['--bw-surface-rgb', '--bw-surface-alpha', '--bw-scrim']) {
              document.body.style.removeProperty(key)
            }
          }
          if (layer) layer.remove()
          if (scrim) scrim.remove()
          layer = scrim = null
        },
      }
    }

    /* ══ store：页与层共用 ═════════════════════════════════════════════════ */

    function createStore(layer) {
      const listeners = new Set()
      let snapshot = {
        cfg: { ...DEFAULT_CFG },
        media: null,
        account: {},
        busy: '',
        note: null,
        loaded: false,
        conflict: false,
        audioBlocked: false,
        position: null,
        resumedAt: 0,
        seeking: false,
      }
      let timer = 0
      let disposed = false
      const seekedListeners = new Set()
      const mediaChangedListeners = new Set()
      let previousMedia = null

      const emit = () => {
        for (const fn of Array.from(listeners)) {
          try {
            fn(snapshot)
          } catch (err) {
            console.error('[bili-wallpaper] listener failed：', err)
          }
        }
      }

      const set = (patch) => {
        snapshot = { ...snapshot, ...patch }
        emit()
      }

      const paint = (opts) => {
        layer.apply(snapshot.cfg, snapshot.media, opts)
      }

      const schedule = (delay) => {
        if (disposed) return
        if (timer) window.clearTimeout(timer)
        const media = snapshot.media
        const wait =
          delay != null
            ? delay
            : media && media.live && media.ok
              ? 25 * 60 * 1000
              : media && media.ok
                ? 20 * 60 * 1000
                : 45 * 1000
        timer = window.setTimeout(() => {
          timer = 0
          refresh(false, true)
        }, wait)
      }

      const refresh = async (force, quiet) => {
        if (disposed) return
        if (!quiet) set({ busy: 'resolve' })
        try {
          const state = await api('/state')
          if (disposed) return
          let media = null
          if (state.config.enabled) {
            const resolved = await api('/resolve' + (force ? '?force=1' : ''))
            if (disposed) return
            media = resolved.media || null
            if (resolved.error && !media) media = { ok: false, error: resolved.error, kind: 'unknown' }
          }
          set({
            cfg: state.config,
            account: state.account || {},
            media,
            loaded: true,
            busy: '',
            position: null,
            ...(quiet ? {} : { note: null }),
          })
          // 续播：先把上次的位置塞进 cfg 的私有字段，交给 showVideo 用
          if (media && media.kind === 'video' && state.config.resume) {
            const key = progressKey(media)
            try {
              const p = key ? await api('/progress?key=' + encodeURIComponent(key)) : null
              if (disposed) return
              if (p && p.progress && p.progress.at > 0) {
                snapshot.cfg = { ...snapshot.cfg, __resumeAt: p.progress.at }
              } else {
                snapshot.cfg = { ...snapshot.cfg, __resumeAt: 0 }
              }
            } catch {
              snapshot.cfg = { ...snapshot.cfg, __resumeAt: 0 }
            }
          } else {
            snapshot.cfg = { ...snapshot.cfg, __resumeAt: 0 }
          }
          // 换了一路源（切P / 换视频 / 关闭背景）就通知 UI 重置本地拖动态，
                // 否则残留的 __seek 会让新片段的滑块卡在旧位置。
                const prevUrl = previousMedia && previousMedia.url
                const nextUrl = media && media.url
                if (prevUrl !== nextUrl) {
                  for (const fn of Array.from(mediaChangedListeners)) {
                    try {
                      fn(media)
                    } catch {
                      /* ignore */
                    }
                  }
                }
                previousMedia = media
                paint({ reload: Boolean(force) })
                schedule()
        } catch (err) {
          if (disposed) return
          set({ busy: '', note: { tone: 'bad', text: String(err.message || err) } })
          schedule(15000)
        }
      }

      const patch = async (body, opts) => {
        if (disposed) return
        set({ busy: 'save' })
        try {
          const r = await api('/config', { method: 'POST', body: JSON.stringify(body) })
          if (disposed) return
          const next = { ...snapshot.cfg, ...r.config }
          const needReload = 'source' in body || 'quality' in body || 'enabled' in body || 'page' in body
          set({ cfg: next, note: opts && opts.quiet ? null : { tone: 'good', code: 'saved' } })
          paint({ reload: false })
          if (needReload) await refresh(true, true)
          else set({ busy: '' })
        } catch (err) {
          if (disposed) return
          set({ busy: '', note: { tone: 'bad', text: String(err.message || err) } })
        }
      }

      const subscribe = (fn) => {
        listeners.add(fn)
        return () => listeners.delete(fn)
      }

      const start = () => {
        refresh(false, false)
      }

      const stop = () => {
        disposed = true
        if (timer) window.clearTimeout(timer)
        listeners.clear()
      }

      // 直播地址过期 / 视频地址失效：立刻重新解析一次（同一媒体只在 20s 内重试一次）
      let lastFatalAt = 0
      layer.onFatal(() => {
        const now = Date.now()
        if (now - lastFatalAt < 20000) return
        lastFatalAt = now
        refresh(true, true)
      })

      // 浏览器拦了有声自动播放：静音先放着，但状态栏要能看见「点一下开声音」
      layer.onBlocked(() => set({ audioBlocked: true }))

      // seek 真正生效后：更新 position、清 seeking 标记、通知 UI 可以收起 __seek
      layer.onSeeked((pos) => {
        set({ position: pos, seeking: false })
        for (const fn of Array.from(seekedListeners)) {
          try {
            fn(pos)
          } catch {
            /* ignore */
          }
        }
      })

      /* ── 进度记忆 ────────────────────────────────────────────────────── */

      let saveTimer = 0
      const flushProgress = (pos) => {
        const media = snapshot.media
        if (!media || media.kind !== 'video' || !snapshot.cfg.resume) return
        if (!pos) return
        // 身份校验：这条进度必须属于「当前正在播的那一路 media」。
        // 切P / 换源后旧 video 还会零星触发 pause、timeupdate，
        // 放任它们写入会把旧P 的位置记到新P 头上（实测踩到过）。
        if (pos.mediaUrl && media.url && pos.mediaUrl !== media.url) return
        if (pos.page != null && media.page != null && Number(pos.page) !== Number(media.page)) return
        if (pos.bvid && media.bvid && pos.bvid !== media.bvid) return

        const key = progressKey(media)
        if (!key) return
        if (saveTimer) window.clearTimeout(saveTimer)
        saveTimer = window.setTimeout(() => {
          saveTimer = 0
          api('/progress', {
            method: 'POST',
            body: JSON.stringify({ key, at: pos.at, duration: pos.duration }),
          }).catch(() => {})
        }, 800)
      }

      layer.onProgress((pos) => {
        set({ position: pos })
        flushProgress(pos)
      })

      layer.onResumed((at) => {
        set({ resumedAt: at, note: { tone: 'good', code: 'resumedAt' } })
      })

      /* ── 播完之后做什么 ──────────────────────────────────────────────── */

      let ending = false
      layer.onEnded(async () => {
        if (ending) return
        ending = true
        try {
          const cfg = snapshot.cfg
          const media = snapshot.media
          // 播完就把这一P的进度清掉，否则下次打开会"续播"到片尾
          const key = media ? progressKey(media) : ''
          if (key) {
            api('/progress', { method: 'POST', body: JSON.stringify({ key, clear: true }) }).catch(() => {})
          }

          const action = cfg.endAction || 'next'
          if (action === 'loop') {
            layer.seek(0)
            layer.play()
            return
          }
          if (action === 'hide') {
            await patch({ enabled: false }, { quiet: true })
            return
          }
          if (action === 'stop') {
            set({ note: { tone: 'good', code: 'ended' } })
            return
          }
          // next：有多P就下一P，最后一P就停住
          const parts = media && Array.isArray(media.parts) ? media.parts : []
          const cur = media ? Number(media.page) || 1 : 1
          const next = parts.find((p) => Number(p.page) > cur)
          if (next) {
            set({
              note: {
                tone: 'good',
                text: `播完 P${cur} → 接着播 P${next.page}${next.title ? ' · ' + next.title : ''}`,
              },
            })
            // patch({page}) 内部已经 await refresh(true)，这里不要再 refresh 一次：
            // 连续两次 refresh 会把刚建好的 video 拆掉重建，播放被打断。
            await patch({ page: Number(next.page) }, { quiet: true })
            layer.play()
          } else {
            set({ note: { tone: 'good', code: 'ended' } })
          }
        } catch (err) {
          set({ note: { tone: 'bad', text: String(err.message || err) } })
        } finally {
          ending = false
        }
      })

      /** 跳到指定秒数（进度条用） */
      const seek = (seconds) => {
        const target = Number(seconds) || 0
        const ok = layer.seek(target)
        if (!ok) return false
        // 先把目标位置写进 position，UI 立刻跟上（不用等 seeked）
        set({
          position: { ...(layer.getPosition() || {}), at: target, duration: snapshot.position?.duration || 0 },
          seeking: true,
        })
        return true
      }

      /** seek 生效后回调（UI 用它清理 __seek，避免滑块弹回） */
      const onSeeked = (fn) => {
        seekedListeners.add(fn)
        return () => seekedListeners.delete(fn)
      }

      /** 换了一路 media（切P / 换源 / 关闭背景）时回调，UI 用它重置本地拖动态 */
      const onMediaChanged = (fn) => {
        mediaChangedListeners.add(fn)
        return () => mediaChangedListeners.delete(fn)
      }

      /** 切到指定分P */
      const goPage = async (page) => {
        const n = Number(page)
        if (!Number.isFinite(n) || n < 1) return
        await patch({ page: n }, { quiet: true })
        await refresh(true, true)
        layer.play()
      }

      /** 用户点「打开声音」：既改配置（下次也出声），也立刻放行当前这路流 */
      const unmute = async () => {
        set({ audioBlocked: false })
        layer.unmute()
        await patch({ muted: false, volume: Math.max(0.6, snapshot.cfg.volume || 0) }, { quiet: true })
      }

      return {
        get snapshot() {
          return snapshot
        },
        subscribe,
        start,
        stop,
        refresh,
        patch,
        set,
        unmute,
        seek,
        onSeeked,
        onMediaChanged,
        goPage,
      }
    }

    /* ══ 设置页 ════════════════════════════════════════════════════════════ */

    function SettingsPage(props) {
      const store = props.store
      const t = props.t
      const [, forceRender] = useState(0)
      const [draft, setDraft] = useState('')
      const [login, setLogin] = useState(null)
      const [drag, setDrag] = useState({})
      const pollTimer = useRef(0)
      const saveTimer = useRef(0)
      const seekFallback = useRef(0)
      const pending = useRef({})
      const mounted = useRef(true)

      /* 滑条：拖动时只改本地显示，停手 220ms 再落盘（否则每一格都打一次后端） */
      const slide = (key, value) => {
        setDrag((prev) => ({ ...prev, [key]: value }))
        pending.current[key] = value
        if (saveTimer.current) window.clearTimeout(saveTimer.current)
        saveTimer.current = window.setTimeout(() => {
          saveTimer.current = 0
          const patch = { ...pending.current }
          pending.current = {}
          setDrag({})
          if (Object.keys(patch).length) store.patch(patch, { quiet: true })
        }, 220)
      }

      /**
       * 进度条松手：发起 seek，并保留 __seek 直到它真正生效。
       *
       * 不能在这里立刻删 __seek：此时 video.currentTime 还没变，
       * snap.position.at 仍是旧值，删掉会让滑块弹回开场。
       * 由 store 在 seek 生效后回调 onSeekDone，再由 commitSeekUI 清理。
       */
      const commitSeekUI = (seconds) => {
        const v = Math.round(Number(seconds) || 0)
        setDrag((prev) => ({ ...prev, __seek: v }))
        store.seek(v)
        // 兜底：某些情况（目标与当前位置相同、或 seeked 没触发）不会回调，
        // 留一个超时把 __seek 收掉，否则滑块会一直卡在用户拖的位置。
        if (typeof window !== 'undefined') {
          if (seekFallback.current) window.clearTimeout(seekFallback.current)
          seekFallback.current = window.setTimeout(() => {
            seekFallback.current = 0
            setDrag((prev) => {
              if (!('__seek' in prev)) return prev
              const next = { ...prev }
              delete next.__seek
              return next
            })
          }, 1500)
        }
      }

      useEffect(() => {
        mounted.current = true
        const unsub = store.subscribe(() => {
          if (mounted.current) forceRender((n) => n + 1)
        })
        // seek 生效后收起 __seek，滑块交还给真实播放位置
        const unsubSeeked = store.onSeeked(() => {
          if (seekFallback.current) {
            window.clearTimeout(seekFallback.current)
            seekFallback.current = 0
          }
          if (!mounted.current) return
          setDrag((prev) => {
            if (!('__seek' in prev)) return prev
            const next = { ...prev }
            delete next.__seek
            return next
          })
        })
        // 切P / 换源：本地拖动态必须清掉，否则新片段的滑块会卡在旧位置
        const unsubMedia = store.onMediaChanged(() => {
          if (seekFallback.current) {
            window.clearTimeout(seekFallback.current)
            seekFallback.current = 0
          }
          if (!mounted.current) return
          setDrag({})
        })
        return () => {
          mounted.current = false
          unsub()
          unsubSeeked()
          unsubMedia()
          if (pollTimer.current) window.clearTimeout(pollTimer.current)
          if (saveTimer.current) window.clearTimeout(saveTimer.current)
          if (seekFallback.current) window.clearTimeout(seekFallback.current)
        }
      }, [store])

      const snap = store.snapshot
      const cfg = snap.cfg || DEFAULT_CFG
      const lastSource = useRef(null)

      // 来源在别处被改（清除 / 换源 / 别的窗口）时，输入框跟着更新
      useEffect(() => {
        if (lastSource.current === cfg.source) return
        lastSource.current = cfg.source
        setDraft(cfg.source || '')
      }, [cfg.source])

      const startLogin = useCallback(async () => {
        if (pollTimer.current) window.clearTimeout(pollTimer.current)
        setLogin({ qr: '', state: 'waiting', message: '' })
        try {
          const r = await api('/login/start', { method: 'POST', body: '{}' })
          if (!mounted.current) return
          if (!r.ok) {
            setLogin({ qr: '', state: 'unknown', message: r.error || '' })
            return
          }
          setLogin({ qr: r.qr, state: 'waiting', message: '' })
          const tick = async (key) => {
            if (!mounted.current) return
            try {
              const p = await api('/login/poll', { method: 'POST', body: JSON.stringify({ key }) })
              if (!mounted.current) return
              if (p.state === 'ok') {
                setLogin(null)
                await store.refresh(true, true)
                return
              }
              setLogin((prev) =>
                prev ? { ...prev, state: p.state, message: p.message || p.error || '' } : prev,
              )
              if (p.state === 'expired' || p.state === 'unknown') return
            } catch (err) {
              if (mounted.current) {
                setLogin((prev) => (prev ? { ...prev, state: 'unknown', message: String(err.message || err) } : prev))
              }
              return
            }
            pollTimer.current = window.setTimeout(() => tick(key), 2000)
          }
          pollTimer.current = window.setTimeout(() => tick(r.key), 1500)
        } catch (err) {
          if (mounted.current) setLogin({ qr: '', state: 'unknown', message: String(err.message || err) })
        }
      }, [store])

      const logout = useCallback(async () => {
        if (pollTimer.current) window.clearTimeout(pollTimer.current)
        setLogin(null)
        try {
          await api('/logout', { method: 'POST', body: '{}' })
          await store.refresh(true, true)
        } catch (err) {
          store.set({ note: { tone: 'bad', text: String(err.message || err) } })
        }
      }, [store])

      const account = snap.account || {}
      const media = snap.media
      const qualities = (media && Array.isArray(media.qualities) && media.qualities) || []
      const busy = snap.busy

      const sw = (on, onClick) =>
        h(
          'button',
          {
            'data-bw-sw': '',
            ...(on ? { 'data-on': '' } : {}),
            type: 'button',
            role: 'switch',
            'aria-checked': on ? 'true' : 'false',
            onClick,
          },
          h('i'),
        )

      const slider = (label, key, min, max, step, value, format) => {
        const shown = key in drag ? drag[key] : value
        return h(
          'div',
          { 'data-bw-row': '', key },
          h('div', { 'data-bw-label': '', style: { minWidth: 96 } }, label),
          h('input', {
            'data-bw-slider': '',
            type: 'range',
            min,
            max,
            step,
            value: shown,
            onChange: (e) => slide(key, Number(e.target.value)),
          }),
          h('div', { 'data-bw-val': '' }, format ? format(shown) : String(shown)),
        )
      }

      /* ── 播放区：只对视频显示进度条与分P ── */
      const playbackBlock = () => {
        const isVideo = media && media.kind === 'video'
        const parts = (isVideo && Array.isArray(media.parts) && media.parts.length > 1) ? media.parts : []
        const curPage = media ? Number(media.page) || 1 : 1
        const pos = snap.position || null
        const at = pos ? pos.at : 0
        const dur = pos && pos.duration > 0 ? pos.duration : (media ? Number(media.duration) || 0 : 0)

        return h(
          'div',
          { 'data-bw-sec': '' },
          h('div', { 'data-bw-h': '' }, t('playback')),

          /* 进度条：只有视频且拿得到时长才显示 */
          isVideo && dur > 0
            ? h(
                'div',
                { 'data-bw-row': '', 'data-bw-seekrow': '' },
                h('div', { 'data-bw-label': '', style: { minWidth: 96 } }, t('progress')),
                h('input', {
                  'data-bw-slider': '',
                  'data-bw-seek': '',
                  type: 'range',
                  min: 0,
                  max: Math.max(1, Math.floor(dur)),
                  step: 1,
                  /*
                   * 滑块位置优先用 __seek：
                   *   · 拖动中 —— 必须跟着手，不能被 timeupdate 拽回去
                   *   · 松手后 —— 仍要保留，直到 seek 真正生效
                   * 松手那一刻立刻删掉 __seek 会让 value 回落到 snap.position.at，
                   * 而 seek 是异步的（currentTime → seeking → seeked → timeupdate），
                   * 这个窗口里 at 还是旧值 ⇒ 滑块"弹回开场"。这是 0.2.1 的 bug。
                   */
                  value: Math.floor('__seek' in drag ? drag.__seek : at),
                  onChange: (e) => {
                    const v = Number(e.target.value)
                    setDrag((prev) => ({ ...prev, __seek: v }))
                    store.seek(v) // 边拖边看画面，拖动手感更直接
                  },
                  // 松手：seek 到位后由 store 回调 commitSeek 清掉 __seek（见下面 commitSeekUI）
                  onMouseUp: (e) => commitSeekUI(Number(e.target.value)),
                  onKeyUp: (e) => commitSeekUI(Number(e.target.value)),
                  onTouchEnd: (e) => commitSeekUI(Number(e.target.value)),
                }),
                h(
                  'div',
                  { 'data-bw-val': '' },
                  `${hms('__seek' in drag ? drag.__seek : at)} / ${hms(dur)}`,
                ),
              )
            : null,

          /* 分P 切换 */
          parts.length
            ? h(
                'div',
                { 'data-bw-row': '' },
                h('div', { 'data-bw-label': '', style: { minWidth: 96 } }, t('part')),
                h(
                  'button',
                  {
                    'data-bw-btn': '',
                    disabled: !parts.some((p) => Number(p.page) < curPage),
                    onClick: () => {
                      const prev = parts.filter((p) => Number(p.page) < curPage).pop()
                      if (prev) store.goPage(prev.page)
                    },
                  },
                  t('prevPart'),
                ),
                h(
                  'select',
                  {
                    'data-bw-select': '',
                    value: String(curPage),
                    onChange: (e) => store.goPage(Number(e.target.value)),
                  },
                  parts.map((p) =>
                    h('option', { key: String(p.page), value: String(p.page) },
                      `P${p.page} ${p.title || ''}`.trim()),
                  ),
                ),
                h(
                  'button',
                  {
                    'data-bw-btn': '',
                    disabled: !parts.some((p) => Number(p.page) > curPage),
                    onClick: () => {
                      const next = parts.find((p) => Number(p.page) > curPage)
                      if (next) store.goPage(next.page)
                    },
                  },
                  t('nextPart'),
                ),
              )
            : null,

          /* 播完之后 */
          h(
            'div',
            { 'data-bw-row': '' },
            h('div', { 'data-bw-label': '', style: { minWidth: 96 } }, t('endAction')),
            h(
              'select',
              {
                'data-bw-select': '',
                value: cfg.endAction || 'next',
                onChange: (e) => store.patch({ endAction: e.target.value }, { quiet: true }),
              },
              h('option', { value: 'next' }, t('endNext')),
              h('option', { value: 'loop' }, t('endLoop')),
              h('option', { value: 'stop' }, t('endStop')),
              h('option', { value: 'hide' }, t('endHide')),
            ),
          ),

          /* 记住进度 */
          h(
            'div',
            { 'data-bw-row': '' },
            h('div', { 'data-bw-label': '', style: { flex: 1 } }, t('resume')),
            sw(cfg.resume !== false, () => store.patch({ resume: !(cfg.resume !== false) }, { quiet: true })),
          ),
          h('div', { 'data-bw-note': '' }, t('resumeHint')),
        )
      }

      const mediaBlock = () => {
        if (!media) {
          return h('div', { 'data-bw-msg': '' }, cfg.source ? (busy ? t('loading') : t('none')) : t('none'))
        }
        const kind = media.kind === 'live' ? t('live') : media.kind === 'video' ? t('video') : ''
        return h(
          'div',
          { 'data-bw-card': '' },
          h(
            'div',
            { 'data-bw-meta': '' },
            media.cover
              ? h('img', { 'data-bw-thumb': '', src: media.cover, alt: '', referrerPolicy: 'no-referrer' })
              : null,
            h(
              'div',
              { 'data-bw-kv': '' },
              h('div', { 'data-bw-strong': '' }, kind ? h('span', { 'data-bw-tag': '' }, kind) : null, media.title || cfg.source),
              h(
                'div',
                { 'data-bw-note': '' },
                [
                  // 多P 视频把「当前第几P」显式写出来，否则切P后画面几乎一样，看不出切没切
                  media.kind === 'video' && media.pages > 1
                    ? `P${media.page || 1}/${media.pages}${media.part ? ' · ' + media.part : ''}`
                    : '',
                  media.owner ? String(media.owner) : '',
                  media.ok ? t('quality') + ' ' + String(media.quality || '') : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
              ),
              media.live && !media.ok ? h('div', { 'data-bw-msg': '', 'data-tone': 'warn' }, t('offline')) : null,
              media.error ? h('div', { 'data-bw-msg': '', 'data-tone': media.ok ? 'warn' : 'bad' }, media.error) : null,
              media.note ? h('div', { 'data-bw-note': '' }, media.note) : null,
            ),
          ),
          h(
            'div',
            { 'data-bw-row': '' },
            h(
              'button',
              { 'data-bw-btn': '', disabled: Boolean(busy), onClick: () => store.refresh(true, false) },
              busy ? t('loading') : t('retry'),
            ),
            h(
              'select',
              {
                'data-bw-select': '',
                value: String(cfg.quality || 0),
                onChange: (e) => store.patch({ quality: Number(e.target.value) }),
              },
              h('option', { value: '0' }, t('auto')),
              qualities.map((q) => h('option', { key: String(q.qn), value: String(q.qn) }, `${q.label} (${q.qn})`)),
            ),
          ),
        )
      }

      return h(
        'div',
        { 'data-bw-page': '' },
        h('div', { 'data-bw-h1': '' }, t('title')),
        h('p', { 'data-bw-lead': '' }, t('lead')),

        h(
          'div',
          { 'data-bw-sec': '' },
          h(
            'div',
            { 'data-bw-row': '' },
            h('div', { 'data-bw-label': '', style: { flex: 1 } }, t('on')),
            sw(cfg.enabled, () => store.patch({ enabled: !cfg.enabled })),
          ),
          h('div', { 'data-bw-note': '' }, t('onHint')),
        ),

        h(
          'div',
          { 'data-bw-sec': '' },
          h('div', { 'data-bw-h': '' }, t('source')),
          h(
            'div',
            { 'data-bw-row': '' },
            h('input', {
              'data-bw-input': '',
              value: draft,
              placeholder: t('sourcePlaceholder'),
              onChange: (e) => setDraft(e.target.value),
              onKeyDown: (e) => {
                if (e.key === 'Enter' && draft.trim()) store.patch({ source: draft.trim(), enabled: true })
              },
            }),
            h(
              'button',
              {
                'data-bw-btn': '',
                'data-primary': '',
                disabled: !draft.trim() || Boolean(busy),
                onClick: () => store.patch({ source: draft.trim(), enabled: true }),
              },
              t('apply'),
            ),
            cfg.source
              ? h(
                  'button',
                  {
                    'data-bw-btn': '',
                    onClick: () => {
                      setDraft('')
                      store.patch({ source: '', enabled: false })
                    },
                  },
                  t('clear'),
                )
              : null,
          ),
          h('div', { 'data-bw-note': '' }, t('sourceHint')),
          mediaBlock(),
        ),

        h(
          'div',
          { 'data-bw-sec': '' },
          h('div', { 'data-bw-h': '' }, t('look')),
          h(
            'div',
            { 'data-bw-row': '' },
            h('div', { 'data-bw-label': '', style: { minWidth: 96 } }, t('fit')),
            h(
              'select',
              {
                'data-bw-select': '',
                value: cfg.fit,
                onChange: (e) => store.patch({ fit: e.target.value }, { quiet: true }),
              },
              h('option', { value: 'cover' }, t('fitCover')),
              h('option', { value: 'contain' }, t('fitContain')),
            ),
          ),
          slider(t('blur'), 'blur', 0, 40, 1, cfg.blur, (v) => v + 'px'),
          slider(t('scrim'), 'scrim', 0, 0.9, 0.05, cfg.scrim, pct),
          slider(t('surface'), 'surface', 0.15, 1, 0.05, cfg.surface, pct),
          h(
            'div',
            { 'data-bw-row': '' },
            h('div', { 'data-bw-label': '', style: { flex: 1 } }, t('mute')),
            sw(cfg.muted, () => store.patch({ muted: !cfg.muted }, { quiet: true })),
          ),
          /* 音量滑条常驻：静音时也看得见，用户随时能拨开（0.1.0 把它藏起来是 bug） */
          slider(t('volume'), 'volume', 0, 1, 0.05, cfg.volume, pct),
          snap.audioBlocked && !cfg.muted
            ? h(
                'div',
                { 'data-bw-msg': '', 'data-tone': 'warn', 'data-bw-audiobar': '' },
                h('span', { style: { flex: 1 } }, t('audioBlocked')),
                h('button', { 'data-bw-btn': '', 'data-primary': '', onClick: () => store.unmute() }, t('soundOn')),
              )
            : null,
          slider(t('rate'), 'playbackRate', 0.5, 2, 0.25, cfg.playbackRate, (v) => v + '×'),
          h(
            'div',
            { 'data-bw-row': '' },
            h('div', { 'data-bw-label': '', style: { flex: 1 } }, t('pauseHidden')),
            sw(cfg.pauseOnHidden, () => store.patch({ pauseOnHidden: !cfg.pauseOnHidden }, { quiet: true })),
          ),
        ),

        /* ── 播放：进度条 / 分P / 播完之后 ────────────────────────────── */
        playbackBlock(),

        h(
          'div',
          { 'data-bw-sec': '' },
          h('div', { 'data-bw-h': '' }, t('account')),
          h(
            'div',
            { 'data-bw-row': '' },
            account.loggedIn && account.face
              ? h('img', { 'data-bw-avatar': '', src: account.face, alt: '', referrerPolicy: 'no-referrer' })
              : null,
            h(
              'div',
              { 'data-bw-label': '', style: { flex: 1 } },
              account.loggedIn ? t('loggedIn') + ' · ' + (account.uname || account.mid || '') : t('loggedOut'),
            ),
            account.loggedIn
              ? h('button', { 'data-bw-btn': '', onClick: logout }, t('logout'))
              : h('button', { 'data-bw-btn': '', 'data-primary': '', onClick: startLogin }, t('login')),
          ),
          h('div', { 'data-bw-note': '' }, t('needLogin')),
          login
            ? h(
                'div',
                { 'data-bw-qr': '' },
                login.qr ? h('img', { src: login.qr, alt: 'QR' }) : null,
                h(
                  'div',
                  { 'data-bw-kv': '' },
                  h(
                    'div',
                    { 'data-bw-strong': '' },
                    login.state === 'scanned' ? t('scanned') : login.state === 'expired' ? t('expired') : t('waiting'),
                  ),
                  h('div', { 'data-bw-note': '' }, t('scanning')),
                  login.message ? h('div', { 'data-bw-note': '' }, login.message) : null,
                ),
              )
            : null,
        ),

        snap.note
          ? h('div', { 'data-bw-msg': '', 'data-tone': snap.note.tone || undefined }, snap.note.code ? t(snap.note.code) : snap.note.text)
          : null,
        snap.conflict && cfg.enabled
          ? h('div', { 'data-bw-msg': '', 'data-tone': 'warn' }, t('conflict'))
          : null,
      )
    }

    /* ══ 插件 ══════════════════════════════════════════════════════════════ */

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.setAttribute('data-plugin-css', TAG)
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => tag.remove()
        }, TAG + ': styles')

        const layer = createLayer()
        const store = createStore(layer)

        const locale = typeof ctx.get === 'function' ? ctx.get('locale') : undefined
        const langOf = () => {
          let active = ''
          try {
            const snap = locale && typeof locale.getLocale === 'function' ? locale.getLocale() : null
            active = String((snap && snap.active) || '')
          } catch {
            active = ''
          }
          if (!active && typeof navigator !== 'undefined') active = String(navigator.language || '')
          return active.toLowerCase().startsWith('zh') ? 'zh' : 'en'
        }
        const tOf = (lang) => (key) => (COPY[lang] && COPY[lang][key]) || COPY.zh[key] || key

        ctx.effect(() => {
          const onVisibility = () => {
            if (!store.snapshot.cfg.pauseOnHidden) return
            layer.setVisible(!document.hidden)
          }
          const onBodyAttr = () => {
            // 明暗主题切换时，面板色的深浅要跟着换
            layer.apply(store.snapshot.cfg, store.snapshot.media, { reload: false })
            store.set({ conflict: document.body ? document.body.hasAttribute('data-we-wallpaper') : false })
          }
          document.addEventListener('visibilitychange', onVisibility)
          const observer = new MutationObserver(onBodyAttr)
          if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'data-we-wallpaper'] })
          onBodyAttr()
          store.start()
          return () => {
            document.removeEventListener('visibilitychange', onVisibility)
            observer.disconnect()
            store.stop()
            layer.dispose()
          }
        }, TAG + ': layer')

        const slots = (typeof ctx.get === 'function' ? ctx.get('slots') : undefined) || ctx.slots
        if (slots) {
          slots.inject('settings.section', () =>
            slots.register(
              {
                name: 'settings.section',
                id: TAG,
                order: 55,
                label: () => (langOf() === 'zh' ? COPY.zh.nav : COPY.en.nav),
              },
              () => {
                const lang = langOf()
                return h(SettingsPage, { store, t: tOf(lang) })
              },
            ),
          )
        }
      },
    }
  },
})