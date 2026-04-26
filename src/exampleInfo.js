export const EXAMPLE_ACCOUNTS = [
  {
    email: 'root@example',
    displayName: 'IntentThread Root',
    role: 'root',
  },
];

export const ROOT_ACCOUNT_EMAIL = EXAMPLE_ACCOUNTS[0].email;

export const DEFAULT_ACCOUNT_SETTINGS = {
  dataSources: {
    importedPaths: [],
    uploadedFiles: [],
  },
  automationPermissions: {
    mode: 'confirm_every_time',
    forceExternalConfirm: true,
    allowCalendarAutomation: true,
    allowBrowserAutomation: false,
  },
};

export const EXAMPLE_DEMANDS = [
  {
    id: 'python-learning',
    title: '整理并启动 Python 学习计划',
    summary:
      '系统在聊天记录、B站观看记录与收藏文章中检测到持续的 Python 学习意图，建议转化为明确学习任务。',
    category: '长期学习目标',
    status: 'pending',
    priority: 'high',
    confidence: 0.92,
    identifiedAt: '2026-04-18 21:30',
    permissionMode: '每次询问我',
    decisionHint: '适合先确认，再选择“添加到日历”或“生成学习计划”。',
    sources: [
      {
        sourceName: '微信聊天导出',
        type: '聊天记录',
        capturedAt: '2026-04-17 22:14',
        snippet: '这周一定要开始学 Python，不然数据分析作业真跟不上了。',
      },
      {
        sourceName: 'Bilibili 收藏夹',
        type: '视频收藏',
        capturedAt: '2026-04-18 10:02',
        snippet: '已收藏《Python 零基础入门 30 天计划》系列教程。',
      },
      {
        sourceName: '浏览器稍后读',
        type: '文章收藏',
        capturedAt: '2026-04-18 11:40',
        snippet: '保存文章《给大学生的 Python 学习路径》。',
      },
    ],
    solutions: [
      {
        id: 'python-calendar',
        name: '添加到日历',
        description: '创建未来 7 天内的两次 Python 学习提醒。',
        kind: 'automation',
        riskLevel: '低风险',
        needsConfirmation: true,
        executionStatus: '待执行',
      },
      {
        id: 'python-plan',
        name: '生成学习计划',
        description: '生成一份 2 周的入门学习节奏建议。',
        kind: 'guidance',
        riskLevel: '无外部写入',
        needsConfirmation: false,
        executionStatus: '待执行',
      },
    ],
    history: [{ time: '2026-04-18 21:30', text: '系统基于 3 个来源聚合生成需求卡片。' }],
  },
  {
    id: 'course-ddl',
    title: '汇总课程作业与截止日期',
    summary:
      '多个课程平台与邮件中出现临近 DDL 的任务，系统建议统一整理为学习任务清单，避免遗漏。',
    category: '课程任务管理',
    status: 'pending',
    priority: 'high',
    confidence: 0.9,
    identifiedAt: '2026-04-19 08:15',
    permissionMode: '每次询问我',
    decisionHint: '适合确认后执行“创建日历提醒”。',
    sources: [
      {
        sourceName: 'Blackboard',
        type: '课程作业',
        capturedAt: '2026-04-19 07:40',
        snippet: 'A 课程论文提交截止：4 月 22 日 23:59。',
      },
      {
        sourceName: '雨课堂',
        type: '课程提醒',
        capturedAt: '2026-04-19 07:45',
        snippet: '形势与政策视频学习剩余 2 节，需于本周内完成。',
      },
      {
        sourceName: '邮箱',
        type: '教师通知',
        capturedAt: '2026-04-19 07:51',
        snippet: 'B 课程编程作业入口已开放，截止日期延长至 4 月 24 日。',
      },
    ],
    solutions: [
      {
        id: 'ddl-calendar',
        name: '创建日历提醒',
        description: '为识别出的 3 个课程任务建立提醒并排序展示。',
        kind: 'automation',
        riskLevel: '低风险',
        needsConfirmation: true,
        executionStatus: '待执行',
      },
      {
        id: 'ddl-checklist',
        name: '生成任务清单',
        description: '按截止时间输出一份课程待办列表。',
        kind: 'guidance',
        riskLevel: '无外部写入',
        needsConfirmation: false,
        executionStatus: '待执行',
      },
    ],
    history: [{ time: '2026-04-19 08:15', text: '系统识别到多个课程来源中的时间紧迫信号。' }],
  },
  {
    id: 'book-purchase',
    title: '跟进《认知觉醒》购书需求',
    summary:
      '用户在聊天、视频与豆瓣标记中多次接触同一本书，适合聚合为一个明确的待办卡片。',
    category: '兴趣消费',
    status: 'confirmed',
    priority: 'medium',
    confidence: 0.83,
    identifiedAt: '2026-04-16 19:50',
    permissionMode: '每隔一段时间询问我',
    decisionHint: '可继续执行“比价搜索”或手动打开图书平台。',
    sources: [
      {
        sourceName: '微信群聊',
        type: '聊天记录',
        capturedAt: '2026-04-14 21:30',
        snippet: '朋友推荐《认知觉醒》，说很适合最近状态不稳定的时候看。',
      },
      {
        sourceName: 'Bilibili 观看记录',
        type: '视频观看',
        capturedAt: '2026-04-15 12:20',
        snippet: '观看“认知觉醒读书笔记”解读视频 18 分钟。',
      },
      {
        sourceName: '豆瓣想读',
        type: '收藏标记',
        capturedAt: '2026-04-16 18:55',
        snippet: '豆瓣标记为“想读”。',
      },
    ],
    solutions: [
      {
        id: 'book-search',
        name: '打开比价建议',
        description: '展示京东、当当与图书馆候补的建议入口。',
        kind: 'guidance',
        riskLevel: '无外部写入',
        needsConfirmation: false,
        executionStatus: '待执行',
      },
    ],
    history: [{ time: '2026-04-16 19:50', text: '需求已被用户确认，等待进一步执行。' }],
  },
  {
    id: 'research-idea',
    title: '整理项目创意碎片并形成行动卡片',
    summary:
      '聊天纪要、临时笔记和阅读报告里出现相似的项目想法，适合汇总为一个可评估的创意需求。',
    category: '知识工作',
    status: 'snoozed',
    priority: 'medium',
    confidence: 0.78,
    identifiedAt: '2026-04-15 14:10',
    permissionMode: '始终允许',
    decisionHint: '用户当前已暂缓，后续可重新确认是否纳入正式工作流。',
    sources: [
      {
        sourceName: '会议纪要',
        type: '协作文档',
        capturedAt: '2026-04-14 18:00',
        snippet: '可以考虑做一个多源信息融合的小工具，减少学生切平台的成本。',
      },
      {
        sourceName: '临时笔记',
        type: '个人笔记',
        capturedAt: '2026-04-15 09:30',
        snippet: '也许能先做成看板，重点不是聊天，而是帮用户判断要不要处理。',
      },
    ],
    solutions: [
      {
        id: 'research-brief',
        name: '生成创意摘要',
        description: '整理当前创意片段，形成一个一页式简报。',
        kind: 'guidance',
        riskLevel: '无外部写入',
        needsConfirmation: false,
        executionStatus: '待执行',
      },
    ],
    history: [{ time: '2026-04-15 15:00', text: '用户选择暂缓，系统将在后续看板中保留该卡片。' }],
  },
  {
    id: 'expired-signal',
    title: '早期健身房咨询意图',
    summary:
      '系统曾识别出健身相关意图，但后续未出现持续信号，用户选择忽略，作为模型反馈样本保留。',
    category: '生活管理',
    status: 'ignored',
    priority: 'low',
    confidence: 0.72,
    identifiedAt: '2026-04-12 09:20',
    permissionMode: '每次询问我',
    decisionHint: '已忽略，不再主动推送。',
    sources: [
      {
        sourceName: '浏览器历史',
        type: '搜索记录',
        capturedAt: '2026-04-12 08:50',
        snippet: '搜索“学校附近健身房月卡价格”。',
      },
    ],
    solutions: [
      {
        id: 'fitness-links',
        name: '展示附近健身房链接',
        description: '列出最近搜索过的健身房页面。',
        kind: 'guidance',
        riskLevel: '无外部写入',
        needsConfirmation: false,
        executionStatus: '未采用',
      },
    ],
    history: [{ time: '2026-04-12 09:22', text: '用户以“不相关”理由忽略该需求。' }],
  },
];
