/**
 * 把 GitHub Release 正文同步成**中英双语**，格式与既有 Release 保持一致：
 *
 *   引子（各版本手写的一句话结论 + 安装命令）
 *   ---
 *   <details open><summary>English</summary>  CHANGELOG.en.md 的同版本段落
 *   <details><summary>简体中文</summary>        CHANGELOG.md 的同版本段落
 *   ---
 *   页脚（对照链接等）
 *
 * 为什么要这个脚本：CHANGELOG.md 与 CHANGELOG.en.md 是并行的两份文件，
 * 发版时手工贴 Release 正文很容易只贴一份 —— 0.3.5 就是这样只贴了中文，
 * 读英文的用户看不到改了什么。这里从两份文件各取同名版本段重新拼装，
 * 逐条 PATCH 到对应 Release 上。
 *
 * **引子与页脚逐字保留**：它们承载的是 CHANGELOG 里没有的信息
 * （这一版最值得说的一句话、安装命令、对照链接），不能被生成逻辑吃掉。
 *
 * 用法：
 *   set GITHUB_TOKEN=gho_xxx
 *   node scripts/sync-releases.mjs                # 同步全部已有 Release
 *   node scripts/sync-releases.mjs --only=0.3.5   # 只同步指定版本
 *   node scripts/sync-releases.mjs --dry-run      # 只打印，不改线上
 *
 * 只处理**已经存在**的 Release：新建 Release 仍由人决定
 * （是否 prerelease、用哪个 tag 都得看情况），这里不擅自新建。
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const owner = 'st21a1'
const repo = 'dsh-bili-wallpaper'
const REGISTRY = 'https://api.github.com'

const token = (process.env.GITHUB_TOKEN || '').trim()
const dryRun = process.argv.includes('--dry-run')
const onlyArg = (process.argv.find((a) => a.startsWith('--only=')) || '').slice('--only='.length).trim()

if (!token && !dryRun) {
  console.error('缺少 GITHUB_TOKEN 环境变量（需要 repo 权限）。')
  process.exit(1)
}

const read = (name) => readFileSync(join(root, name), 'utf8')

/**
 * 从 changelog 里取出某个版本的正文。
 * 以 `## [x.y.z]` 起头，到下一条 `## [` 或 `---` 分隔线为止，
 * 并去掉标题行本身（Release 标题里已经有版本号了）。
 */
function sectionOf(changelog, version) {
  const lines = changelog.split(/\r?\n/)
  const startRe = new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\]`)
  let start = -1
  for (let i = 0; i < lines.length; i++) {
    if (startRe.test(lines[i])) {
      start = i
      break
    }
  }
  if (start < 0) return null

  const body = []
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## \[/.test(lines[i])) break
    if (/^---\s*$/.test(lines[i])) break
    body.push(lines[i])
  }
  return body.join('\n').trim() || null
}

/* 版本顺序以中文 CHANGELOG 为准（两份文件的版本集合必须一致） */
const zh = read('CHANGELOG.md')
const en = read('CHANGELOG.en.md')
const versions = [...zh.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map((m) => m[1])

const enVersions = new Set([...en.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map((m) => m[1]))
const missingEn = versions.filter((v) => !enVersions.has(v))
if (missingEn.length) {
  console.error('CHANGELOG.en.md 缺少这些版本，先补齐再同步：' + missingEn.join(', '))
  process.exit(1)
}

const isRule = (line) => /^---\s*$/.test(line)

/**
 * 从现有正文里切出**引子**和**页脚**，两者都要逐字保留。
 *
 * 引子 = 第一条 `---` 之前的内容（一句话结论 + 安装命令 + 说明）。
 * 页脚 = 最后一条 `---` 之后的内容；但只有它确实像页脚（含链接或链接文字）
 *        时才认，否则视为没有页脚 —— 免得把正文尾部误当页脚。
 */
function splitBody(body) {
  const lines = body.split(/\r?\n/)

  let firstRule = lines.findIndex(isRule)
  if (firstRule < 0) return { intro: body.trim(), footer: '' }

  let lastRule = -1
  for (let i = lines.length - 1; i > firstRule; i--) {
    if (isRule(lines[i])) {
      lastRule = i
      break
    }
  }

  const intro = lines.slice(0, firstRule).join('\n').trim()
  let footer = ''
  if (lastRule > firstRule) {
    const tail = lines.slice(lastRule + 1).join('\n').trim()
    // 页脚应当很短且含链接；否则不算页脚，直接丢弃（正文以 details 结尾）
    if (tail && tail.length < 700 && /\[[^\]]+\]\(/.test(tail)) footer = tail
  }
  return { intro, footer }
}

function buildBody(version, existing) {
  const zhBody = sectionOf(zh, version)
  const enBody = sectionOf(en, version)
  if (!zhBody || !enBody) throw new Error(`取不到 ${version} 的正文`)

  const { intro, footer } = splitBody(existing || '')

  const parts = []
  if (intro) parts.push(intro, '', '---', '')
  parts.push(
    '<details open>',
    '<summary><b>English</b></summary>',
    '',
    enBody,
    '',
    '</details>',
    '',
    '<details>',
    '<summary><b>简体中文</b></summary>',
    '',
    zhBody,
    '',
    '</details>',
  )
  if (footer) parts.push('', '---', '', footer)

  return parts.join('\n')
}

async function api(path, init = {}) {
  const res = await fetch(REGISTRY + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'dsh-bili-wallpaper-release-sync',
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    /* 非 JSON 就保留原文 */
  }
  return { status: res.status, ok: res.ok, json, text }
}

/* 拉取现有 Release，避免对不存在的版本 POST（那会新建 Release） */
const list = await api(`/repos/${owner}/${repo}/releases?per_page=100`)
if (!list.ok) {
  console.error(`列 Release 失败：HTTP ${list.status} ${list.text.slice(0, 200)}`)
  process.exit(1)
}
const byTag = new Map(list.json.map((r) => [r.tag_name, r]))

const wanted = onlyArg ? [onlyArg] : versions
const targets = wanted.filter((v) => byTag.has('v' + v))
const skipped = wanted.filter((v) => !byTag.has('v' + v))

console.log(`待同步 ${targets.length} 个 Release` + (skipped.length ? `，跳过（无对应 Release）：${skipped.join(', ')}` : ''))

let changed = 0
let same = 0
for (const version of targets) {
  const release = byTag.get('v' + version)
  const body = buildBody(version, release.body)

  if (release.body === body) {
    same++
    console.log(`  = v${version} 已是最新`)
    continue
  }
  if (!/English/.test(release.body || '') || !/简体中文/.test(release.body || '')) {
    console.log(`  ! v${version} 原本缺一种语言（${release.body ? release.body.length : 0} 字符）`)
  }

  if (dryRun) {
    console.log(`  ~ v${version} 将更新（${release.body ? release.body.length : 0} → ${body.length} 字符）`)
    changed++
    continue
  }

  const res = await api(`/repos/${owner}/${repo}/releases/${release.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ body }),
  })
  if (!res.ok) {
    console.error(`  ✗ v${version} 更新失败：HTTP ${res.status} ${res.text.slice(0, 200)}`)
    process.exitCode = 1
    continue
  }
  changed++
  console.log(`  ✓ v${version} 已更新为双语（${body.length} 字符）`)
}

console.log(`\n更新 ${changed} 个，已是最新 ${same} 个`)
