/**
 * 构建：把 hls.js 内联进 client.src.js，产出 client.js
 * ---------------------------------------------------------------
 * 浏览器半端不经过打包器（直接由 __ModuleLoader__ 取 fetch 到的文件），
 * 所以这里做一次最小的「文本拼接」：把 hls.light.min.js 整段塞到
 * `/*__HLS_INLINE__*\/` 处，它会挂 globalThis.Hls，随后立刻被读走并清掉。
 *
 * 用法：node build.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const src = readFileSync(here + 'client.src.js', 'utf8')
const hls = readFileSync(here + 'vendor/hls.light.min.js', 'utf8')

const marker = '/*__HLS_INLINE__*/'
if (!src.includes(marker)) throw new Error('client.src.js 里找不到 ' + marker + ' 占位')

// hls.js 是 UMD：在 factory 里运行时没有 module/exports，会自己挂到 globalThis.Hls。
// 结尾的 sourceMappingURL 注释也一并去掉，避免浏览器去拉一个不存在的 .map。
const payload = '\n/* ---- hls.js (light build) ---- */\n' + hls.replace(/\/\/# sourceMappingURL=.*$/m, '') + '\n/* ---- hls.js end ---- */\n'

const out = src.replace(marker, payload)
writeFileSync(here + 'client.js', out, 'utf8')
console.log('client.js 已生成：', out.length, 'bytes（hls.js', hls.length, 'bytes）')

/*
 * 版本一致性校验：/state 返回的版本号写死在 index.js 里，包版本在 package.json。
 * 两者一旦漂移，插件市场与日志会显示旧版本号（0.3.5 就踩过一次：包里 0.3.5，
 * /state 仍报 0.3.4）。这里构建即失败，避免再发出去一个自相矛盾的包。
 */
const pkg = JSON.parse(readFileSync(here + 'package.json', 'utf8'))
const hostSrc = readFileSync(here + 'index.js', 'utf8')
const declared = /version:\s*'([\d.]+)'/.exec(hostSrc)
if (!declared) throw new Error('index.js 里找不到 version: \'x.y.z\' 字段')
if (declared[1] !== pkg.version) {
  throw new Error(
    `版本不一致：index.js 写的是 ${declared[1]}，package.json 是 ${pkg.version}。` +
      '先跑 node scripts/sync-version.mjs（或改对 package.json）再构建。',
  )
}
console.log('版本一致：', pkg.version)