# Agent Teams 本地适配

版本 `0.1.33+mathmodel.3`，目标内核 `0.2.2-rc.5`。

## 上游基线

择取上游 `@nanmicoder/dsh-agent-teams@0.1.33`（rc.5 原生，`compatibility.json` 的 `recommendedHost` 即 `0.2.2-rc.5`）。该 npm 产物无 `gitHead`，以 tarball shasum `8dab6868618ad14c8c8ff8e144af21749f9d7184` 作为溯源标识。预构建来自审计过的上游产物，不在本机编译。

## 吸收上游（整体采纳）

- `lib/`（99 个文件，含新增 `runtime-control.js`、`telemetry.js`、team-console / active-route-reporting / member-delegation-depth 等 rc.5 期模块）、`locale/`（`en.json`、`zh.json`）、`assets/`（新增 `icon.png`）、`release-notes/`、`README.md`、`README_ZH.md` 全部整体替换为上游 0.1.33。
- `compatibility.json` 采纳上游 rc.5 矩阵：15 个精确宿主，`0.2.2-rc.5` 为唯一 recommended；上游已移除 `0.2.2-rc.3`。
- `cordis.patch.yml`、`pnpm-workspace.yaml`、`devDependencies` 与上游逐字节一致（开发基线仍为 `0.2.1-rc.2`，属上游 supportedHosts，无需为 rc.5 抬升），直接沿用。
- `package.json` 以上游 0.1.33 为底，吸收 `icon`、`./locale/*.json` 导出、上游 `scripts` 链与 `dsh.client.inject`。

## 保留本地精华

- **fail-closed 精确兼容矩阵**：`scripts/compatibility.mjs` 与 `scripts/doctor.mjs` 保留本地 STRICT 版本（上游 0.1.30→0.1.33 这两个脚本基线未变，本地在其上做的精确宿主枚举改造即为精华）。`generateHostPeers` 将全部 `dsh-*` peer 与 `engines.dsh` 同步枚举为 `compatibility.json` 的 15 个精确宿主；`validatePackageCompatibility` 强制 peer/engines/devDeps/overrides 一致，doctor 仅对精确白名单内的宿主判定 installable，杜绝宽泛 `>=` 静默放行未来宿主。
- **行为回归套件** `test/`（`fallback-tdd.mjs`、`harness-compat-tdd.mjs`、`member-failure-tdd.mjs`、`issue-336.test.mjs`、`workspace-activity.test.mjs` 及 `fixtures/`）保留。这些测试以具名导出黑盒方式校验 `lib/`，经 `node_modules` 符号链接解析宿主内核，须在 rc.5 宿主安装后运行。
- `peerDependencies` 中 `cordis`/`schemastery` 沿用上游 `*`、`react` 沿用 `^18.2.0 || ^19.0.0`（非 dsh 内核，不参与精确枚举）；`files` 在上游基础上追加本文件，不含 `src`。

## 移除与说明

- 删除 0.1.30 期审计 `src/`（42 个 git 跟踪文件，可经 git 恢复）。上游 0.1.33 仅发布 lib，旧 src 已不对应所采纳的 lib，保留会造成审计误导；行为回归以 `test/` 为准。
- 本地 `lib/client.js` 相对上游 0.1.30 的差异经逐行核验为**纯外观**（CSS module 哈希前缀 `eDfHrq_*`/`in7Jnq_*`/`p-mL2G_*`/`YF3AOG_*` 与构建路径字符串），无任何 inject/sessions/remote/slots 语义改动，故无需重贴客户端补丁，直接采纳上游 0.1.33 `client.js`。
- doctor 在旧 rc.3 宿主上按设计 fail-closed（`Unsupported host 0.2.2-rc.3; recommended target is 0.2.2-rc.5`），待 Phase E 安装 rc.5 宿主后转为通过。

## 完整性封签

`scripts/reviewed-plugin-lock.json` 的 teams 条目以 `reviewedPluginDigest`（对插件目录排除 `node_modules`/`.git`/`test`/`tests` 后的 SHA-256）重新封签，version 与 provenance.host 同步至 `0.1.33+mathmodel.3` / `0.2.2-rc.5`。