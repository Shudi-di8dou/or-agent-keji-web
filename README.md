# OR agent for Keji‘s group

[打开网页工作台](https://shudi-di8dou.github.io/or-agent-keji-web/) · [下载 Kj-OR 桌面版（Windows x64）](https://shudi-di8dou.github.io/or-agent-keji-web/downloads/Kj-OR-Setup-x64.msi)

## 开始使用

1. 选择 DeepSeek、OpenAI、同济大学校内模型 API 或自定义接口。填入可用的模型名称和个人 API Key，点「验证并进入工作台」。验证会发出一次简短的模型请求，供应商可能计费。
2. 直接输入问题，或将 DOCX、PDF、MD、TXT、PY、CSV、JSON、LP 文件拖入输入区。Enter 发送，Shift + Enter 换行。每次最多 8 个文件，每个不超过 10 MB，附件正文合计最多 6 万字符。扫描件需先识别文字。代码仅作为文本读取。
3. 点击右上角的运行数量查看当前子 Agent、执行轨迹和用时。普通问题可直接回答。线性或混合整数线性优化任务会生成数学模型，在本机运行 HiGHS 并复核数值，同时由模型审查约束，最后解释结果。
4. 「模型」可导出 JSON 和标准 LP 文件。「求解结果」可导出包含模型、结果和审查意见的 JSON。LP 变量和约束分别按 JSON 中的顺序从 v0 和 r0 编号，非零目标常数用固定变量 fixed_one 表示。求解器的最优性仅针对生成的模型，业务假设和约束仍需人工确认。
5. 在左栏新建项目、管理对话或继续追问。重新打开后需重新验证密钥。

## 接口与数据

- 模型需支持 HTTPS 和 OpenAI 兼容的 Chat Completions 接口，并允许来自当前客户端的跨域请求。自定义接口请核对目标域名。校内用户可通过页面上的学校官网链接登录，再回到工作台填写有权使用的模型接口信息。超算作业账号不会自动换取 API Key。
- 密钥仅在当前页面内存中使用。客户端直接向所选服务商发送模型请求，包括本轮问题、附件文本和对话上下文。不同角色可能多次调用同一接口，请先核对数据授权、模型上下文长度和费用。请勿在文件或问题中包含密码和密钥。
- 项目、对话和附件提取文字保存在当前浏览器或桌面端的本地存储中。两端不自动同步，清理站点数据会失去记录。在共用设备上请使用独立的系统或浏览器用户，断开模型连接不会删除记录。
- 内置求解器最多接受 500 个变量、1500 条约束，求解时限 20 秒。网页版首次加载求解器最多等待 3 分钟，桌面版已内置所需文件。模型输出长度和质量仍取决于所选接口。

## 桌面安装

下载并双击安装包，安装完成后可从桌面或开始菜单打开 **Kj-OR**。需要 Windows x64、.NET Framework 4.8 和 Microsoft Edge WebView2 Runtime。安装包未做代码签名。模型调用需要网络，客户端与求解器在本机运行。可在 Windows 已安装的应用中卸载，用户对话资料保留在本机。

1.0.1 安装包 SHA-256 为 `d848f085e5ecf3d3244d4b868b1b543d812aa74777c314b14c1db5a0cec27d25`。

## 项目组成

这里发布独立的轻量客户端，私有研究框架不随客户端分发。网页通过 GitHub Pages 提供，桌面端使用相同的界面和本地静态资源。第三方依赖包括 HiGHS、PDF.js 及 fflate，许可证随 vendor 目录提供。

在 Windows 构建桌面版时，准备 WiX 4.0.6、Python 3 和 Microsoft.Web.WebView2 NuGet 包。将 net462 的 Core 和 WinForms DLL、win-x64 的 WebView2Loader.dll 及 LICENSE.txt 放到同一个依赖目录。在仓库根目录运行 `python desktop/build.py <依赖目录> <wix.exe路径>`，然后更新安装包校验值。
