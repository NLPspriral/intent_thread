#!/usr/bin/env python3
from __future__ import annotations

import json
import os
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
import cgi


HOST = "127.0.0.1"
PORT = 8000
UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "mock_uploads")


EXAMPLE_DEMANDS = [
    {
        "id": "python-learning",
        "title": "整理并启动 Python 学习计划",
        "summary": "系统在聊天记录、B站观看记录与收藏文章中检测到持续的 Python 学习意图，建议转化为明确学习任务。",
        "category": "长期学习目标",
        "status": "pending",
        "priority": "high",
        "confidence": 0.92,
        "identifiedAt": "2026-04-18 21:30",
        "sources": [
            {
                "sourceName": "微信聊天导出",
                "type": "聊天记录",
                "capturedAt": "2026-04-17 22:14",
                "snippet": "这周一定要开始学 Python，不然数据分析作业真跟不上了。",
            },
            {
                "sourceName": "Bilibili 收藏夹",
                "type": "视频收藏",
                "capturedAt": "2026-04-18 10:02",
                "snippet": "已收藏《Python 零基础入门 30 天计划》系列教程。",
            },
            {
                "sourceName": "浏览器稍后读",
                "type": "文章收藏",
                "capturedAt": "2026-04-18 11:40",
                "snippet": "保存文章《给大学生的 Python 学习路径》。",
            },
        ],
    },
    {
        "id": "course-ddl",
        "title": "汇总课程作业与截止日期",
        "summary": "多个课程平台与邮件中出现临近 DDL 的任务，系统建议统一整理为学习任务清单，避免遗漏。",
        "category": "课程任务管理",
        "status": "pending",
        "priority": "high",
        "confidence": 0.9,
        "identifiedAt": "2026-04-19 08:15",
        "sources": [
            {
                "sourceName": "Blackboard",
                "type": "课程作业",
                "capturedAt": "2026-04-19 07:40",
                "snippet": "A 课程论文提交截止：4 月 22 日 23:59。",
            },
            {
                "sourceName": "雨课堂",
                "type": "课程提醒",
                "capturedAt": "2026-04-19 07:45",
                "snippet": "形势与政策视频学习剩余 2 节，需于本周内完成。",
            },
            {
                "sourceName": "邮箱",
                "type": "教师通知",
                "capturedAt": "2026-04-19 07:51",
                "snippet": "B 课程编程作业入口已开放，截止日期延长至 4 月 24 日。",
            },
        ],
    },
    {
        "id": "book-purchase",
        "title": "跟进《认知觉醒》购书需求",
        "summary": "用户在聊天、视频与豆瓣标记中多次接触同一本书，适合聚合为一个明确的待办卡片。",
        "category": "兴趣消费",
        "status": "confirmed",
        "priority": "medium",
        "confidence": 0.83,
        "identifiedAt": "2026-04-16 19:50",
        "sources": [
            {
                "sourceName": "微信群聊",
                "type": "聊天记录",
                "capturedAt": "2026-04-14 21:30",
                "snippet": "朋友推荐《认知觉醒》，说很适合最近状态不稳定的时候看。",
            },
            {
                "sourceName": "Bilibili 观看记录",
                "type": "视频观看",
                "capturedAt": "2026-04-15 12:20",
                "snippet": "观看“认知觉醒读书笔记”解读视频 18 分钟。",
            },
            {
                "sourceName": "豆瓣想读",
                "type": "收藏标记",
                "capturedAt": "2026-04-16 18:55",
                "snippet": "豆瓣标记为“想读”。",
            },
        ],
    },
    {
        "id": "research-idea",
        "title": "整理项目创意碎片并形成行动卡片",
        "summary": "聊天纪要、临时笔记和阅读报告里出现相似的项目想法，适合汇总为一个可评估的创意需求。",
        "category": "知识工作",
        "status": "snoozed",
        "priority": "medium",
        "confidence": 0.78,
        "identifiedAt": "2026-04-15 14:10",
        "sources": [
            {
                "sourceName": "会议纪要",
                "type": "协作文档",
                "capturedAt": "2026-04-14 18:00",
                "snippet": "可以考虑做一个多源信息融合的小工具，减少学生切平台的成本。",
            },
            {
                "sourceName": "临时笔记",
                "type": "个人笔记",
                "capturedAt": "2026-04-15 09:30",
                "snippet": "也许能先做成看板，重点不是聊天，而是帮用户判断要不要处理。",
            },
        ],
    },
    {
        "id": "expired-signal",
        "title": "早期健身房咨询意图",
        "summary": "系统曾识别出健身相关意图，但后续未出现持续信号，用户选择忽略，作为模型反馈样本保留。",
        "category": "生活管理",
        "status": "ignored",
        "priority": "low",
        "confidence": 0.72,
        "identifiedAt": "2026-04-12 09:20",
        "sources": [
            {
                "sourceName": "浏览器历史",
                "type": "搜索记录",
                "capturedAt": "2026-04-12 08:50",
                "snippet": "搜索“学校附近健身房月卡价格”。",
            }
        ],
    },
]


STATUS_TO_INT = {
    "pending": 0,
    "confirmed": 1,
    "snoozed": 2,
    "completed": 3,
    "ignored": 4,
    "deleted": 5,
}


PRIORITY_TO_INT = {
    "low": 0,
    "medium": 1,
    "high": 2,
}


def to_iso_timestamp(value: str) -> str:
    if not value:
        return datetime.now().isoformat(timespec="seconds")

    normalized = value.replace("/", "-").strip()
    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%d %H:%M:%S"):
        try:
            parsed = datetime.strptime(normalized, fmt)
            return parsed.isoformat()
        except ValueError:
            continue
    return normalized.replace(" ", "T")


def demand_to_intent(demand: dict) -> dict:
    sources = demand.get("sources") or []
    created_time = to_iso_timestamp(sources[0].get("capturedAt") if sources else demand.get("identifiedAt", ""))
    source_snippets = [
        {
            "platform": source.get("sourceName") or "unknown",
            "content": source.get("snippet") or "",
            "create_time": to_iso_timestamp(source.get("capturedAt", demand.get("identifiedAt", ""))),
        }
        for source in sources
    ]
    contents = "\n".join(
        [
            f"# {demand['title']} 的建议方案",
            "",
            f"**目标**：{demand['summary']}",
            "",
            "## 推荐步骤",
            "- 明确这个需求的完成标准与时间边界。",
            "- 先整理相关资料，再拆成 2 到 3 个可执行的小步骤。",
            "- 如果涉及截止日期，优先创建提醒并安排最近一次行动。",
            "",
            "## 下一步动作",
            f"- 今天先推进：{demand['title']}",
            "- 完成后记录结果，便于后续继续跟进。",
        ]
    )
    return {
        "id": demand["id"],
        "title": demand["title"],
        "summary": demand["summary"],
        "status": STATUS_TO_INT.get(demand.get("status"), 0),
        "priority": PRIORITY_TO_INT.get(demand.get("priority"), 1),
        "confidence": demand.get("confidence", 0),
        "source_snippets": source_snippets,
        "source_count": len(source_snippets),
        "created_time": created_time,
        "label": demand.get("category", ""),
        "contents": contents,
    }


def build_payload() -> dict:
    export_time = datetime.now().isoformat()
    intents = [demand_to_intent(demand) for demand in EXAMPLE_DEMANDS]
    return {
        "export_time": export_time,
        "total_intents": len(intents),
        "intents": intents,
    }


class RequestHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/demand":
            self._send_json(200, build_payload())
            return
        if parsed.path == "/health":
            self._send_json(200, {"ok": True, "service": "demand-mock"})
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/rawdata":
            self._handle_rawdata_upload()
            return
        self._send_json(404, {"error": "Not found"})

    def log_message(self, format: str, *args) -> None:
        return

    def _send_json(self, status_code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _handle_rawdata_upload(self) -> None:
        form = cgi.FieldStorage(
            fp=self.rfile,
            headers=self.headers,
            environ={
                "REQUEST_METHOD": "POST",
                "CONTENT_TYPE": self.headers.get("Content-Type", ""),
            },
        )

        uploaded_fields = form["files"] if "files" in form else []
        path_fields = form["paths"] if "paths" in form else []

        if not isinstance(uploaded_fields, list):
          uploaded_fields = [uploaded_fields]
        if not isinstance(path_fields, list):
          path_fields = [path_fields]

        os.makedirs(UPLOAD_DIR, exist_ok=True)

        uploaded = []
        failed = []
        uploaded_at = datetime.now().isoformat()

        for index, file_field in enumerate(uploaded_fields):
            try:
                filename = os.path.basename(file_field.filename or f"upload-{index}")
                raw_path = path_fields[index].value if index < len(path_fields) else filename
                stored_id = f"raw_{int(datetime.now().timestamp() * 1000)}_{index}"
                stored_name = f"{stored_id}_{filename}"
                stored_path = os.path.join(UPLOAD_DIR, stored_name)
                data = file_field.file.read()
                with open(stored_path, "wb") as output:
                    output.write(data)

                uploaded.append(
                    {
                        "name": filename,
                        "path": raw_path,
                        "stored_id": stored_id,
                        "uploaded_at": uploaded_at,
                    }
                )
            except Exception as error:
                failed.append(
                    {
                        "name": getattr(file_field, "filename", f"upload-{index}"),
                        "path": path_fields[index].value if index < len(path_fields) else "",
                        "error": str(error),
                    }
                )

        self._send_json(
            200,
            {
                "ok": True,
                "uploaded": uploaded,
                "failed": failed,
            },
        )


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), RequestHandler)
    print(f"Demand mock server running at http://{HOST}:{PORT}")
    print(f"GET http://{HOST}:{PORT}/api/demand")
    server.serve_forever()


if __name__ == "__main__":
    main()
