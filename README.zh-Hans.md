# 艺术馆藏

[English](README.md)

## 概述 {#overview}

检索大都会艺术博物馆馆藏，按原始年代和材质对比作品，整理可回查馆方原页的图注。使用图片前，请逐件核对权利状态。

## 功能 {#features}

- 查看部门编号，按关键词、作者或文化、年代、媒材和有无图像筛选。搜索返回作品 ID。按 ID 查看单件藏品的馆藏号、原题、作者、年代原文、材质、尺寸、权利说明和原页。
- 在支持预览的原生客户端查看符合开放要求的单件图像。缺图、权利受限或图片失效时，可继续查阅元数据和馆方链接。
- 在工作区收藏带抓取时间的图注。只读小组件最多读取最近 20 条本地记录。打开艺术馆藏可查看完整引文。再次使用前请在艺术馆藏中回查当前记录。

## 开始使用 {#getting-started}

1. 在兼容的工作区安装艺术馆藏，在指定领域启用。选择大都会艺术博物馆来源，允许查询部门、检索、查看单件及原生展示。保留读取本地列表的操作，选择由艺术馆藏管理的数据集。只允许展示时仍可检索和查看作品，收藏列表为空。
2. 查看部门列表并输入所选部门的 ID，或输入英文关键词。按作者或文化筛选时需要关键词，限定年代时请同时填起止年份。批准查询后，在筛选条件和每页数量不变时查看下一页。修改条件或翻页凭据过期后重新检索。
3. 将结果中的作品 ID 复制到编号输入框，查看单件。核对年代原文和馆方署名，复制图注，再与其他编号的作品对照。支持原页跳转的宿主会请你确认后再打开馆方记录。收藏快照仅显示地址。预览过期或失败时，重新查看详情以核验权限。
4. 收藏前先在来源设置中启用存储权限，允许本地变更。重新打开作品，在五分钟内用同一设备批准收藏。在本地收藏中对照多件作品的年代和技法。跳过 20 或 40 条后刷新可查看较早记录，改为 0 可回到最新结果。展开具体记录可移除收藏。如果发生冲突或未收到回执，先刷新列表，核对结果后再决定是否重试。
5. 在「编辑小组件」中预览**大都会艺术博物馆收藏夹**，可选小号（1 × 1）、中号（2 × 1，默认）或大号（2 × 2）。预览只用虚构作品，不读取个人收藏或馆方目录。将小组件添加到仪表板，选择相同的来源和数据集。刷新时仅读取工作区，按抓取时间从新到旧显示。小组件不能取图、向对话分享或编辑收藏。可在领域内停用此来源。撤销存储权限或解除绑定前，先复制需要保留的引文。

## 示例 {#examples}

为版画课准备讲义时，查找 Drawings and Prints 部门。以 Rembrandt 为关键词，启用作者或文化和有图筛选。打开三件不同编号的作品，比较年代原文与版画技法，逐件核实图像是否开放。数量不足时说明缺口或调整筛选条件。

在对话中使用**比较大都会艺术博物馆藏品**，要求每幅作品附一行带馆方署名和链接的图注。每次批准只读一页编号或一件作品。收到结果后本轮不再调用工具，后续逐件查证。仅比较当前获准使用的记录。技能不能观看或导出图片。未授权模型处理时可直接在原生页面查阅和复制图注。

## 使用条件 {#requirements}

使用 Aides 0.8.6 或更高版本，需支持展示协议 4 和已审查的大都会艺术博物馆适配器。客户端与工作区主机均需具备 service v1、ecosystemServices v2、serviceGroups v1 和 widgetPresentation v1。请先升级不兼容的一端。正式分发另需获准进入目录。[馆藏公开接口](https://metmuseum.github.io/)需联网，无需馆方账户、密钥或付费订阅。界面支持英语和简体中文，馆藏资料保留原文。

从第 0 项开始分页，默认每页最多 100 项，上限 500 项。总数超过 10,000 时请缩小范围。单件缺失时可继续核对其他作品。超时或断网后，等服务恢复再试。遇限流或服务暂停时请按提示等待，至少五秒。宿主对所有馆方请求共享每秒最多 80 次的预算。

## 权限 {#permissions}

Aides 向馆方发送获准的查询、筛选条件或编号及宿主请求标识。请勿在查询中填写隐私信息。外部操作只读，不上传整段对话。预览会向馆方复查作品详情，并请求其图像服务。每次详情审批仅能为发起设备提供一次临时预览，最多在内存展示一分钟。组件回包不含图址，图片不落盘，离线不重放。

原生展示、本地存储、本地模型、云端模型分别授权。只有获准的模型才能接收有限的馆藏字段，外部文字仅作为数据处理。组件不提供后台刷新、索引、向量化、批量导出或向其他服务转交功能。收藏只含标题、作品 ID、来源、语言、元数据版本、抓取时间、原页、图注与本地记录信息。撤销存储或来源权限会清除相应收藏，独立用户文件不受影响。重装后需重新选择来源及数据集，重新授权不能恢复已清除的记录。

按[馆方开放政策](https://www.metmuseum.org/policies/image-resources)，基础馆藏数据采用 CC0，图片另行判断。有图筛选仅说明存在图片。预览需满足公版标记有效、图址通过校验、版本可核实、权利说明无冲突等条件。图注保留原题、作者、年代原文、媒材、大都会艺术博物馆馆名、馆方署名与原页。开放图片注明抓取时为 CC0。另行用图前核查原页开放标志、[馆方问答](https://www.metmuseum.org/policies/frequently-asked-questions-image-and-data-resources)、[使用条款](https://www.metmuseum.org/policies/terms-and-conditions)、第三方权利与目标用途。存疑时不使用该图。

## 开发 {#development}

使用 Node.js 24.12 或更高版本。开发中的源码需要支持 connectors/ 和 widgetPresentation v1 的已审查工具。将 AIDES_COMPONENT_CLI 设为该工具中 cli/index.mts 的绝对路径。复验原版 1.0.0 时使用[固定版本工具](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020)中 cli/index.mts 的绝对路径，CLI 和 SDK 使用同一版本。按[英文开发步骤](README.md#development)执行检查。安装前确认 `inspect` 的 hostRequirements 包含 service v1、ecosystemServices v2 和 serviceGroups v1。开发中的源码还需包含 widgetPresentation v1。

~~~sh
node "$AIDES_COMPONENT_CLI" inspect
node "$AIDES_COMPONENT_CLI" validate
node "$AIDES_COMPONENT_CLI" locales
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/art-1.0.0.zip dist/art-1.0.0.zip.sha256
~~~

把 AIDES_DEBUG_SERVER 设为对应调试版 AidesServer 的绝对路径。以下隔离安装验证会配对一个临时本机客户端，核对两份页面和空数据集，最后移除组件。

~~~sh
node "$AIDES_COMPONENT_CLI" inspect dist/art-1.0.0.zip
node test/isolated.mjs dist/art-1.0.0.zip
~~~

获得公开查询许可后，可在最后一条命令追加 `--public`，验证部门、两页检索、单件和临时预览，随后在隔离环境添加、核对并移除一条本地收藏。全程无需模型或个人账户。用隔离的 AidesDesktop 检查页面和小组件的正常、空、出错与拒绝状态，复测撤权、过期版本、编辑冲突、中断和配对客户端。初始数据集结构版本为 1。升级失败时保留可用安装。今后迁移先校验副本再切换。原稿、测试与开发资料留在 component/ 之外。

## 贡献 {#contributing}

遵循[贡献指南](CONTRIBUTING.md)，同时提供允许和拒绝路径的合成用例。同步更新翻译、示例及[更新日志](CHANGELOG.zh-Hans.md)。

## 许可 {#license}

组件采用 [MIT 许可](LICENSE)。馆方资料另按权限一节列出的条款使用。
