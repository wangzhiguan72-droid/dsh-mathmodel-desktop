# DSH 0.2.2-rc.5 内核升级与自建插件适配记录

目标内核固定为 **@deepseek-ai/dsh@0.2.2-rc.5**（预览版，npm `latest`/`next` 同指此版）。不使用会漂移的 `0.3.0-alpha` / `0.2.3-alpha` 通道；全部 **330** 个官方 DSH 包保持同一版本。桌面 Web 插件家族固定 **@linxin666/dsh-web-all@0.4.21**（rc.5 内核上最后一条兼容线；0.4.22+ 已迁到 `>=0.2.3-alpha` 通道）。数学建模版应用编号同步为 **0.2.2-rc.5**。

升级前完整备份：`D:/deepseek harness/backups-20261212-kernel-022-rc5/`。部署时另对 7 个生产目录（应用 + 现用 profile + 5 个插件）各保留原目录备份 `*.pre022-rc5-20261212`。用户 `cordis.patch.yml` 逐字节保留（SHA-256 `d15996023b639d9a6b5e08591e3d35449e79e57550b4eeec7d72e320b2888a7c`，升级前=升级后=现用一致），Fusion 账本状态（`state.sqlite`/`-shm`/`-wal`）保留。

## 最终适配

三个自建 fork（team / fusion / cotext）按「吸收上游精华、保留本地进阶」合并；其余插件随原仓库更新。

| 部件 | 版本 / 处理 |
| --- | --- |
| 数学建模及交接（mathmodel） | 0.1.2；rc.5 兼容门（`peerDependencies` 的 `@deepseek-ai/dsh` 与 `dsh-session` 含 rc.5）；保留展平 startActivation、预留 childId、caller 交付与结构化回执、取消时等 disposer 完成再释放写锁 |
| Fusion（fork） | 0.2.12+mathmodel.3；上游基线 0.2.12（commit `e4f02836`）。**吸收上游 rc.5 原生 host**：`scope.tools.restrict/get/schemas/resolve`、批次 execute、具名子代理树 `rootOf`、activation 生命周期取代上一轮本地桥接；host 与客户端整体采纳上游预构建 `lib`（不再本地编译），`src` 同步上游 rc.5 原生源码供审计。**唯一保留本地精华**＝客户端注入 `sessions`/`remote`/`remote.session`（`src/client/index.ts` 与 `lib/client.js` 两处），上游新增 `locale` 注入原样保留；随上游移除 `tool-table`；`fusion-prebuilt-lock.json` 源码/产物双哈希封签，`assertFusionLock` 不符即中断构建 |
| Teams（fork） | 0.1.33+mathmodel.3；上游基线 `@nanmicoder/dsh-agent-teams@0.1.33`（rc.5 原生，tarball shasum `8dab6868`）。**整体吸收上游** `lib/`（99 文件，新增 `runtime-control`/`telemetry`/team-console/active-route-reporting/member-delegation-depth 等）、`locale`/`assets`/`README`；`compatibility.json` 采纳上游 15 精确宿主矩阵（rc.5 唯一 recommended，已移除 rc.3）。**保留本地精华**＝fail-closed 精确兼容矩阵（`scripts/compatibility.mjs`/`doctor.mjs` STRICT 版，`generateHostPeers` 全量枚举、`validatePackageCompatibility` 强制一致、doctor 仅精确白名单判 installable）与行为回归套件 `test/`；删除过时 0.1.30 `src/`（可经 git 恢复）；`lib/client.js` 差异逐行核验为纯外观（CSS 哈希/构建路径），直接采纳上游；`reviewed-plugin-lock.json` 重新封签 |
| Context（fork） | 0.93.0+mathmodel.3；上游基线 0.93.0（commit `113ea7a4`）。**整体采纳上游**：注册者归属修复已上游原生化（`ts`/`ns`/`rs`/`os(e,t)` 与本地 attribution 逻辑一致，按真实 traced receiver 归属、卸载还原），本地进阶被取代、无精华丢失；删除过时 `src/host/attribution.ts` 及整个 src 树；`lib`/`locale`/`cordis.patch.yml` 取上游（patch 逐字节一致）；仅保留 `+mathmodel.3` 标记、`dshReleases` 显式 `0.2.2-rc.5+`、`mathmodelAdaptation` 溯源块；回归夹具重定基到上游压缩标识符（`ts`/`rs`/`as`/`is`/`Ko`/`Jo`） |
| Sandbox Auto | 0.2.0；随上游更新，保留自建策略，`compatibility.json` 含 rc.5 |
| 桌面 Web 插件 | WebAll 0.4.21。**本轮核心修复**：`web-all@0.4.21` 将 community-plugins/pet/preset-center/skin-center 声明为 `^0.4.21`（caret），会漂移到 0.4.24（需 `>=0.2.3-alpha.4`）而在 rc.5 被禁用。新增显式 `@linxin666` overrides 将这四行钉到精确 0.4.21（peer `>=0.2.2-rc.2`，rc.5 兼容）；`profile-web` overrides 294→298，json/yaml 条目集对齐；24 必需行 + liangshen 可选 = **25 active** |

自建持久化记录沿用官方 `appendPluginRecord` 写 `plugin:mathmodel/*`；task / math-workbench 专用预设由启动迁移（`migrateFusionBundle` → `restoreSpecializedPresets` → `installTaskCapabilityPresets` → `installWorkbenchPreset`）安装，不在种子 `cordis.patch.yml` 内。

## 验证证据

证据目录：`D:/deepseek harness/_kernel-022-rc5-20261212/` 与本仓库 `dist/kernel-022-rc5-audit/`。下列除明确标注「适配阶段留存」外，均为本轮实跑、带退出码与 JSON 收据。

- **数学建模插件**：211 项全部通过（`_rc5-mathmodel.log`，`MATHMODEL_EXIT=0`）。
- **桌面全量回归**：316 项，314 通过、2 个旧版本专用用例跳过（`_rc5-desktop-final.log`，`DESKTOP_FINAL_EXIT=0`）；其中 `tests/reviewed-plugin-fixes.test.mjs` 的 **6 项（4 Fusion + 2 Context 归属）全部通过**（日志 184–189 行 ✔）。
- **Teams**：82 项顺序运行全部通过（`_rc5-teams-seq.log`，pass 82 / fail 0）。并发运行命中 Windows 临时目录清理竞态 `ENOTEMPTY`（`_rc5-teams.log`，`TEAMS_EXIT=1`），属 teardown 竞态而非插件逻辑回归，顺序运行复核为绿。
- **Fusion 严格 TypeScript 检查**：适配阶段以 TypeScript 7.0.2 验证，留存 `_kernel-022-rc5-20261212/fusion-tsconfig.json` 与空诊断日志 `fusion-typecheck.log`。本轮 Fusion 采纳上游官方预构建 `lib` + 定向客户端补丁（非本地编译），仓库内未安装其 dev 类型检查工具链，故**未重跑静态类型检查**；其 rc.5 行为由桌面 6 项回归 + e2e + 打包冒烟 + verify:win + 现用验收在运行时覆盖。
- **真实完整 Host 本地模型桩 e2e**：主代理 → delegate → rc.5 原生子代理 → scoped structured_output → 回执/账本结算；`sessionVersion 4`、`liveChildren []`、`violations []`、`externalModelRequests 0`、`plugin:mathmodel/capabilities-confirmed` 事件齐全（`native-handoff-e2e.json`）。
- **Windows 完整应用打包冒烟**：5 核心插件 active、`failed []`、`degraded []`、model-fusion settings 200、task/math-workbench 预设不 broken、`appVersion 0.2.2-rc.5`、界面显示「桌面版 0.2.2-rc.5」、渲染异常 0、`modelRequestsSent false`、正常关闭（`packaged-smoke-final.json`）。
- **Windows 包生命周期 verify:win**：seed / leave / reseed 三阶段各 **25 active family rows、0 degraded**、6 shared packages、`fusionBundleEnabled`、`activeFusionRows 1`；bundledNode v24.20.0 / npm 11.19.0 / pnpm 11.24.0（`verify-windows-package-receipt.json`，`VERIFYWIN_WEBFIX_EXIT=0`）。
- **部署**：7 个原子目录交换（应用 + 现用 profile + 5 插件），各备份 `*.pre022-rc5-20261212`；门控＝打包冒烟 pass + 应用已关闭（Win32_Process 计数 0）+ patch sha 不变；`ensureFrameworkCohort` 链接 6 个共享包（cordis/cosmokit/dsh-brand/dsh-hooks-claude-code/dsh-typert-protocol/schemastery）；host version rc.5；patch sha old=new=`d1599602`（`deployment.json`，status `deployed`）。应用 stage 53,779 文件 / 330 官方包。
- **最终现用配置验收（live）**：实际安装 rc.5，真实 home 启动，5 核心插件 active、`failed []`、`hasCompleteWebFamily('0.4.21')===true`、`degraded []`、task/math-workbench 预设正常、**79 个历史会话可列出、运行中会话 0**、`paidModelRequestsSent false`、正常关闭（`live-profile-verification.json`，`LIVE_VERIFY_WEBFIX_EXIT=0`）。

## 恢复与边界

- 本轮**未发送真实付费模型请求**；实际模型服务可用性不由本地桩测试证明。
- **已 git commit 并发布 GitHub release**（用户明确指示「git commit 可以采用了然后再发送 release」后执行）：适配提交 `dfd9c2d`（`feat(kernel)`，224 文件）+ 发布支持提交 `c146623`（`chore(release)`，扩展 `publish-desktop-release.mjs` 版本白名单）；推送分支 `0.2.2-rc.5` 与注解标签 `v0.2.2-rc.5`（指向 `c146623`）。`publish-desktop-release.mjs --publish --bridge-published` 发布 release **v0.2.2-rc.5**（releaseId 480213310、latest、draft/prerelease 均 false），5 项资产（ZIP / EXE / `desktop-update.json` / `SHA256SUMS.txt` / `release-notes`）远端 digest 与本地逐一一致；默认更新 feed `releases/latest/download/desktop-update.json` 经匿名下载与本地逐字节校验通过（`0.1.3-bridge.1 → 0.2.2-rc.5` 两步桥接路线）。`.pnpm-store/`（300M 包缓存）未纳入提交。
- 会话跨格式回退必须同时恢复升级前应用与数据快照（7 个 `*.pre022-rc5-20261212` 目录备份 + `backups-20261212-kernel-022-rc5/`）；不要仅替换旧内核后打开新会话。
- Teams fail-closed 精确矩阵只支持声明中固定的内核组合；doctor 在旧 rc.3 宿主上按设计拒绝（`Unsupported host 0.2.2-rc.3`）。
- Web 家族钉扎教训：仅钉 `web-all` 不足够——其四个 `^0.4.21` 传递行必须显式 overrides 钉到精确 0.4.21，否则漂移到 alpha 通道在 rc.5 被禁用、家族残缺。

## 最终本机验收

2026-12-13：实际安装内核 **0.2.2-rc.5**；现用配置启动通过，五个核心插件全部 active、无降级项，完整 0.4.21 Web 家族（25 active rows），任务/工作台预设正常，79 个历史会话可列出、运行中会话为 0，验收应用正常关闭。用户 `cordis.patch.yml` 逐字节保留（sha `d1599602`），Fusion 账本状态保留。完整结论及部署索引：`D:/deepseek harness/_kernel-022-rc5-20261212/UPGRADE-COMPLETE.json`。

应用编号同步：`package.json` 0.2.2-rc.5，重建后的 EXE/ASAR/ZIP，Windows 已安装应用界面显示「桌面版 0.2.2-rc.5」，IPC 版本读数验证通过，渲染异常为 0。

分发物以 `--prepackaged` 从已验证的 `dist/win-unpacked` 重建（跳过重复打包）：NSIS 安装器 **568.4 MB**（596,040,167 字节，PE/NullsoftInst 结构校验通过、已签名、含 blockmap，SHA-256 `90fb847b…`）；ZIP 便携包 **766.8 MB**（804,062,077 字节，60,157 条目、EOCD 与中央目录完整，SHA-256 `f6a4e576…`）。完整哈希与部署索引见 `UPGRADE-COMPLETE.json`。现用宿主清单已重生成（`docs/installed-host-inventory.json`：259 条目 / 224 激活 / 10 预设，完整 0.4.21 家族、0 降级）。

分发物已移入 `dist/release-0.2.2-rc.5/`，经 `verify-windows-artifacts.mjs` 全量校验（`ok:true`、host rc.5 / web 0.4.21、53,781 文件、ZIP↔win-unpacked 一致、NSIS `7z t` 通过），并随 GitHub release **v0.2.2-rc.5** 发布（releaseId 480213310，latest）；`--plan` 预检与 `--publish` 均退出 0，在线更新清单匿名复核逐字节一致。