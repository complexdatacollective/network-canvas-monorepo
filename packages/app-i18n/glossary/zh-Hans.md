# Simplified Chinese (zh-Hans) terminology glossary

How Network Canvas names its concepts and interfaces in Simplified Chinese. It
applies to every surface with Simplified Chinese text: the apps' and packages'
catalogs, networkcanvas.com, the documentation and protocol text. Translate
with it, and review translations against it. The terms come from the Simplified
Chinese the apps already ship, so a page names a screen, button or setting the
way the reader sees it in the app.

This glossary is new and holds only the terms decided so far. When a
translation needs a term that is not here, look for it in the catalogs first
(`apps/*/src/locales/zh-Hans.json`, `packages/*/src/locales/zh-Hans.json`),
then add it here in the same change. A new or changed entry is verified like
any translation (see the `verifying-translations` skill), and catalog strings
that use an old term change with it. Traditional Chinese has its own glossary,
`zh-Hant.md`; keep the two in step.

## Register and typography

- Address the reader as 您, as the apps do.
- Full-width punctuation in Chinese text, including brackets: "协议架构（schema）".
  No space next to full-width punctuation.
- Quote interface text with “ ” (U+201C, U+201D; nested ‘ ’), as the catalogs do.
- One half-width space between Chinese characters and Latin letters, digits,
  inline code or a link: "架构版本 8", "Network Canvas 协议",
  "`.netcanvas` 文件".

## Never translated

Network Canvas, Architect, Interviewer, Fresco, Studio, file formats
(`.netcanvas`, CSV, GraphML), the name JSON Schema, and anything inside code
blocks or inline code. "Architect" is never written 架构师 and never shortened to
架构.

## Concepts

| English                                       | Simplified Chinese           | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| protocol                                      | 协议                         | Only the interview design file (`.netcanvas`). A network protocol is named ("HTTPS"), or 网络协议 when generic. A licence is 许可证 and terms of use are 使用条款.                                                                                                                                                                                                                                                                                 |
| schema                                        | 架构                         | The protocol file format specification; schema 8 and schema 9 are its versions. Never bare (see below). Never 模式, 结构描述 or 结构定义.                                                                                                                                                                                                                                                                                                          |
| endpoint (of a model server)                  | 端点                         | As Fresco’s "兼容 S3 的端点". Architect’s protocol review with a model of the researcher’s own.                                                                                                                                                                                                                                                                                                                                                    |
| context window, context length                | 上下文窗口、上下文长度       | How much text a language model can read at once.                                                                                                                                                                                                                                                                                                                                                                                                   |
| string                                        | 字符串                       | A piece of protocol or interface wording that can be translated, the unit that the translation table lists and counts. Counted with 个: "# 个字符串", "此字符串". Never 项, 条目 or 文本 for one string: 文本 is text in general, as in 插入由此阶段自动填充的文本.                                                                                                                                                                                |
| edge, edge type                               | 关系、关系类型               | A line between two nodes, and the codebook type that it belongs to. "Connect" in the names of interfaces and tasks is 连接 (连接节点, 允许的连接); the edge itself is always 关系.                                                                                                                                                                                                                                                                 |
| directed, undirected (edge type)              | 有向、无向                   | Whether the edges of an edge type point from one node to the other.                                                                                                                                                                                                                                                                                                                                                                                |
| source node, target node                      | 源节点、目标节点             | The node that a directed edge starts at, and the node that it points to.                                                                                                                                                                                                                                                                                                                                                                           |
| allowed connections                           | 允许的连接                   | The setting of an edge type that lists the pairs of node types that its edges can join. “允许的连接” in quotation marks when named in a sentence.                                                                                                                                                                                                                                                                                                  |
| focal node                                    | 焦点节点                     | On a One-to-Many Dyad Census (一对多二元组普查), the node that the participant is asked about; the other nodes are listed below it.                                                                                                                                                                                                                                                                                                                |
| listed nodes, listed node type                | 列表中的节点、列表节点类型   | On a One-to-Many Dyad Census, the nodes shown in the list below the focal node. 列表节点类型 is the type of the nodes in that list, as the stage editor names it.                                                                                                                                                                                                                                                                                  |
| layout                                        | 布局                         | A named set of node positions that stages share. Every control that chooses one is labelled 布局. 布局属性 is only the node attribute that stored positions before schema 9.                                                                                                                                                                                                                                                                       |
| Position nodes, Nominate nodes, Connect nodes | 定位节点、提名节点、连接节点 | The three tasks of a Sociogram prompt. A positioning, nominating or connecting task is 定位任务, 提名任务 or 连接任务.                                                                                                                                                                                                                                                                                                                             |
| nominate, nomination                          | 提名                         | A person or other network member that the participant names or selects in answer to a prompt: the answers to a name generator, the relatives selected on a Family Pedigree nomination prompt (提名提示), and the nodes tapped during the Nominate nodes task. Compounds: 提名属性, 提名配置, 提名顺序, 提名限制; removing a nomination is 取消提名. The research term, as in 同伴提名法. Never 命名 (giving a name), 标记, 任命, 选择 or 突出显示. |
| nominated node                                | 被提名的节点                 | As a noun phrase. In a sentence, prefer the active form: 参与者提名了哪些节点.                                                                                                                                                                                                                                                                                                                                                                     |
| highlight                                     | 突出显示                     | Showing nodes with visual emphasis, as a Narrative preset does (突出显示项 is one entry in a preset's list). Also used in upgrade notes for the highlighting that prompts had before schema 9, and for how a nominated node looks on the canvas. Never used for the act of nominating, which is 提名.                                                                                                                                              |

## Logic in text and dynamic labels

Text that shows values (a prompt, a form question, a node type's own label) can
hold logic: an "If" whose rules the researcher sets, or different wording for
each of an attribute's answers. The terms are the ones the editors ship.

| English                    | Simplified Chinese        | Notes                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| dynamic label              | 动态标签                  | The node type editor's section and toggle; “动态标签” when named in a sentence.                                                                                                                                                                                                                                                                                                                                         |
| default label              | 默认标签                  | The label the interview would otherwise choose for a node.                                                                                                                                                                                                                                                                                                                                                              |
| logic (inserted in a text) | 逻辑                      | "插入逻辑", "逻辑按钮". Not 跳过逻辑, which is skip logic.                                                                                                                                                                                                                                                                                                                                                              |
| If / If not                | 如果 / 如果不满足         | Names of a block's rows; “如果” in quotation marks when named in a sentence.                                                                                                                                                                                                                                                                                                                                            |
| Else if / Else if not      | 否则如果 / 否则如果不满足 |                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Otherwise                  | 否则                      | The row shown when no rule set is met.                                                                                                                                                                                                                                                                                                                                                                                  |
| wording                    | 措辞                      | One version of a text: "每个回答使用不同的措辞".                                                                                                                                                                                                                                                                                                                                                                        |
| scenario, case             | 情况                      | One of the situations for which a piece of wording has its own version, such as a question about the participant and the same question about someone else. The wording written for one scenario is a 措辞. Architect names each scenario with "当…时" ("当此人是参与者时"). "每种情况使用不同的措辞", "请为每种情况填写内容", "在“…”这种情况下". Not 场景, which the catalogs keep for its everyday sense ("使用场景"). |
| number of edges            | 关系数量                  | The function that counts a node's edges.                                                                                                                                                                                                                                                                                                                                                                                |
| pill                       | 胶囊块                    | The chip an inserted value or piece of logic is shown as.                                                                                                                                                                                                                                                                                                                                                               |
| emoji                      | 表情符号                  |                                                                                                                                                                                                                                                                                                                                                                                                                         |
| syringe button             | 注射器按钮                | The toolbar button that opens the menu of values.                                                                                                                                                                                                                                                                                                                                                                       |

## Writing about the schema

架构 is the term the apps ship ("架构版本 {version}", "升级到架构版本 {version}"), and the one Microsoft (XML 架构, Active Directory 架构) and Google BigQuery (表架构) use for "schema". Database textbooks use 模式; we deliberately do not, because the apps already use 模式 for "mode" (只读模式) and "pattern" (遗传模式).

Without context a reader takes 架构 as "architecture", even in 协议架构 or
架构版本; the forms below are clearer once the English has been given. App
catalogs carry no gloss, so prefer the version forms there.

These rules apply wherever 架构 renders "schema", app catalogs included:

- **Never bare.** 架构 is directly preceded by 协议 (协议架构) or
  directly followed by 版本 or by a space and a version number (架构版本,
  "架构 9"). Prefer the version forms. Not "新架构", "该架构", "升级架构", "架构验证", "架构迁移", "此协议的架构".
- **Common phrases:** "升级到架构版本 9", "迁移到架构版本 9", "较新的架构版本", "较旧的架构版本", "不支持的架构版本", "根据协议架构验证协议". The protocol is what is upgraded, migrated or validated: "将协议升级到架构版本 9", never "升级协议架构" or "协议架构验证". Follow the English verb, "upgrade" as 升级 and "migrate" as 迁移, except when naming the action of an app's button, which takes the button's verb (升级).
- **In sentences, write 架构版本 N**: "采用架构版本 8 的协议", "将协议升级到架构版本 9". "架构 N" is for
  headings, tables and short labels ("架构 8 功能"), and only where
  that heading, table row or label names no app version.

Do not use 架构 for anything but the schema. Architecture is named by the platform ("x64", "ARM64") or written 处理器体系结构, 系统体系结构. Do not write 协议结构, one character away from 协议架构; name the parts of a protocol instead.

On documentation and website pages, Updates posts and release notes, also:

- **Gloss once per page**, on the first mention in the page's own words (not a heading, not quoted
  interface text), with the English source term: "协议架构（schema）", "架构版本（schema version）",
  "架构版本 9（schema 9）". One gloss covers every form on the page. Never
  "架构（schema）". If every mention is a heading or quoted interface text, add a sentence
  that carries the gloss.
