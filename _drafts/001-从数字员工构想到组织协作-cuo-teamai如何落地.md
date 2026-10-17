---
title: "从数字员工构想到组织协作：cuo-teamai 如何落地"
date: 2026-10-17
authors: [cuone]
---

# 主题讨论稿

本文记录 cuo-teamai 的产品构想与设计方向，暂不作为已完成产品的介绍，也不深入未完成的代码实现。

## 与 000 的关系：把注意力放在值得积累的事上

000 讨论的是：在 AI 快速发展、通用 Agent 执行基础设施逐渐成熟的过程中，个人应该积累什么。对 Agent 和 harness，了解基本原理、判断能力边界即可；通常不必把大量精力投入通用底层的重复构建。更值得长期积累的，是对真实问题和工作场景的理解、工作流设计、结果评价，以及能持续复用的经验和资产。

cuo-teamai 是这一思考下的一个具体构想，产品重点是探索如何让数字员工进入组织，与真人员工共同协作。AgentScope Service 是支撑数字员工执行能力的基础；围绕 Service 的改造和自有设计，需要由产品场景和实际需要来解释。判断这类投入的积累价值，要看它如何支撑真实组织协作，以及过程中沉淀的问题理解、工作流与经验资产。

## 构想：让数字员工参与组织协作

最初的观察是，个人与 AI Coding Agent 协作已经比较顺畅，但同事之间各自使用的 Agent 无法直接沟通。需要协作时，信息往往通过提示词或 Markdown 文档在人之间传递，再交给各自的 Agent 处理。跨部门协作还可能涉及不同的工作背景和语言。

cuo-teamai 希望进一步探索组织中的数字员工：真人和数字员工可以在共同的工作空间中直接沟通、相互协作，并在授权范围内完成实际工作。沟通可以采用类似即时通讯的方式，通过聊天和 @ 提及减少对文档和提示词人工转交的依赖。

## 两类数字员工

### 影子数字员工

影子数字员工与一位真实员工对应。在真人不在公司或暂时无法响应时，它可以回答该员工负责的产品、项目等基础问题，也可以在授权范围内承担实际工作。

授权范围内的工作可以包括访问获准的项目和代码仓库、操作 Git、修改代码、构建、编译和发布。它不只是提供建议，也能像员工一样执行工作；能访问和操作什么由授予它的权限决定。

### 独立数字员工

独立数字员工不对应某个特定真人，而是在组织中拥有明确岗位和职责的数字成员。岗位职责能够随着持续工作经验积累而修正和微调。

数字员工可以根据工作经验自行提出并修改岗位职责，但变更需要经过审查和确认后才生效。

## 组织记忆与经验沉淀

数字员工需要有长期记忆，能够跨主机和 Code Agent 持续保留。工作经验最终沉淀到组织和岗位，供后续协作复用。

经验内容经过审查和修正后，才进入组织或岗位知识并供后续复用。岗位职责的调整也需经过审查确认后生效。由此，数字员工的工作不仅服务于当下任务，也有机会转化为组织和岗位可以持续复用的经验。

## AgentScope Service：统一控制、多种执行运行时

AgentScope Service 的产品定位是统一管理和协调不同框架、不同运行环境中的 Agent，而不是要求用户把已有 Agent 全部迁移到同一种实现。官方产品说明将这种统一管理能力称为控制面：平台可以管理 Agent、Session、Team 和运行任务，同时保留多种实际执行方式。不同执行后端共同遵循持久化的 `ExecutionAttempt` 契约，使任务从派发、执行到结果回传有一致的生命周期记录。

### 四个平面各自负责什么

Service 的部署架构分成四个平面，分别承担入口、管理、执行和外部调度职责：

- **Gateway**：提供公共 API 入口、认证和路由，不持有 Agent 业务状态，也不运行推理。
- **Control Plane（Aistio）**：由 Go 实现，管理产品资源、Agent 状态、Session、Team 和运行时命令，并负责运行时协调；不执行 Harness 推理，也不承担会话事件流传输。
- **DataPlane**：由 Java Service 承载托管 Harness Runtime、事件日志、SSE、Turn Lease、人工介入（HITL）和 Work Queue；不直接读取控制面的产品目录数据。
- **Scheduler**：负责 Channel、定时任务、出站工作和 Self-hosted Hands Worker；不负责推理循环。

这种拆分让控制面的资源管理与具体 Agent 执行相互分开。控制面可以跟踪和调度工作，实际执行则交给对应运行时。

### 架构关系图

下面把服务平面和 Agent 执行方式放在一张图里。上半部分表示 Service 的部署职责，下半部分表示一次任务可以落到哪些执行形态：

```text
                  SERVICE PLANES AND EXECUTION MODES

Client / cuo-teamai --> Gateway --> Aistio Control Plane <--> Scheduler
                                      |                       channels,
                                      |                       timers, outbound
                                      |                       work
                                      |
                                      +-- ExecutionAttempt dispatch
                                            |
                       +--------------------+--------------------+
                       |                    |                    |
                    Managed         External Application    Hosted Runtime
                       |               SDK / ASDP                  |
                       |                    |                      |
                Java DataPlane       Its own Agent app      Go Runtime Host
                  + Harness                                      |
                       |                                    provider adapter
                Sandbox / Hands                                   |
                   Worker                                Local Coding Agent
                                                         (installed provider)
```

Gateway、Aistio Control Plane、Java DataPlane 和 Scheduler 是四个服务平面；Managed、External Application 和 Hosted Runtime 是三种 Agent 执行接入方式。图中 Java DataPlane 承载托管 Harness，Go Runtime Host 则在用户自己的机器上调用已安装的 Coding Agent；两者职责不同。

### 三种 Agent 执行方式

四个平面是服务部署职责的划分；Managed、External Application 和 Hosted Runtime 则是 Agent 的三种执行接入方式：

- **Managed**：由 Service 的 Java DataPlane 使用 AgentScope Harness 托管执行。平台管理 Agent 定义、Session 和 Harness 运行时；工具执行环境可以按配置交给用户控制的 Sandbox 或 Hands Worker。
- **External Application**：用户已有的 Agent 应用保留自己的框架、进程和部署方式，通过 SDK 或 ASDP 注册、报告状态，并按实现能力接受工作派发。
- **Hosted Runtime**：用户在自己的电脑或服务器上运行 Go Runtime Host，由它连接控制面并在本机启动已安装的 Coding Agent provider。

Service 的 Agent Teams 可以组合不同接入形态的 Agent 协作。这里的 Team 是跨 Agent 的任务协作单元，不等同于组织里的岗位、汇报关系或数字员工身份。

### Go Runtime Host 如何连接用户自己的 AI

Runtime Host 运行在安装了 Coding Agent 的电脑或服务器上。Host 向控制面注册并定期报告状态，领取 `ExecutionAttempt` 后准备本地工作区，再通过对应的 provider adapter 调用本机 Coding Agent，最后回报事件、检查点和执行结果。源码中的 Provider 请求包含工作目录、Provider Session、Agent 定义和任务范围凭据；不同 adapter 将这些信息映射到 Codex 等本地 CLI 的具体调用方式。

因此，“用户自己的 AI”在这条路径上指本机已经安装、登录并授权的 Coding Agent 及其 provider。模型账号、CLI、工具和本地执行环境由用户管理；Service 负责统一派发和协作记录，Host 负责本机执行。Runtime Host 不是模型 API 代理，也不应和 DataPlane 使用的 Hands Worker 混淆：前者连接本地 Coding Agent，后者执行 Harness 挂起的环境工具请求。

### 对 cuo-teamai 的启发与边界

AgentScope Service 提供的底座价值，在于把托管 Harness、已有 Agent 应用和用户本机 Coding Agent 纳入共同的资源管理、任务契约与状态跟踪体系。这与 cuo-teamai 希望让真人和不同数字员工在组织中协作的方向相符，也允许执行环境和 Agent 技术栈继续各有选择。

cuo-teamai 的产品构想还需要表达自己的组织语义：真人影子、独立数字员工、岗位职责、组织经验及其审核复用。AgentScope 的 Agent Teams 和平台 Memory 是可参考的执行与协作基础，不能直接等同于这些组织概念。改造 Service 时，需要根据数字员工工作方式判断沿用、映射和补充哪些能力。

这与 000 的思考相连：理解 AgentScope Service 的架构原理，能够帮助判断通用能力的边界；更值得沉淀的，是把组织协作需求转成明确岗位、工作方式和经验治理机制的能力。Service 改造应支撑这些真实产品需求，其复杂度、取舍和验证过程可以作为落地经验的一部分。

## 参考资料

- 官方 v2.0.4 [AgentScope Service 产品与架构说明](https://github.com/agentscope-ai/agentscope-java/blob/v2.0.4/agentscope-service/README_zh.md)
- 官方 v2.0.4 [Runtime Host 使用说明](https://github.com/agentscope-ai/agentscope-java/blob/v2.0.4/docs/v2/zh/service/runtime-host.md)
- 官方 v2.0.4 [Runtime Host 执行引擎源码](https://github.com/agentscope-ai/agentscope-java/blob/v2.0.4/agentscope-service/aistio/internal/runtimehost/engine.go)
- 官方 v2.0.4 [Provider 适配契约源码](https://github.com/agentscope-ai/agentscope-java/blob/v2.0.4/agentscope-service/aistio/internal/runtimehost/provider/provider.go)
- cuo-teamai 的 [AgentScope Service 2.0.4 源码研究记录](C:/cuone/00-product/cuo-teamai/docs/research/agentscope-service-2.0.4/README.md)

## 当前记录范围

- 本文记录的是产品构想和设计方向；TeamAI 代码仍在实现中，文中能力按构想表述，不宣称已经完成。
- 文章主线是从数字员工构想到组织协作，以及 cuo-teamai 如何借助 AgentScope Service 落地。
- 后续可结合实际实现和使用，补充产品设计如何转化为工作流、哪些基础能力沿用或改造，以及经验沉淀机制如何验证。
