"""
Track 日志分类工具
从 track_search 返回的 JSON 中提取并归类错误日志。

用法:
  cat logs.json | python classify_track_logs.py
  python classify_track_logs.py < logs.json

输入格式: track_search 返回的 JSON，包含 logs 数组，每条有 time / message 字段
输出: 按 (错误描述, 错误码) 分组的统计表格
"""

import json, re, sys
from collections import defaultdict

# 匹配消息中的 [描述 {} #ErrorCode:CODE] 片段
PATTERN = re.compile(r"\[(.+?)\s*\{\}\s*#ErrorCode:(\w+)\]")


def classify(logs: list[dict]) -> dict:
    """对日志列表按 (描述, 错误码) 分组统计。"""
    groups = defaultdict(lambda: {"count": 0, "times": [], "ips": set(), "error_code": ""})

    for log in logs:
        msg = log.get("message", "")
        m = PATTERN.search(msg)
        if not m:
            # 无法解析的日志归入 unknown
            key = f"(unknown)  (N/A)"
            groups[key]["count"] += 1
            groups[key]["times"].append(log.get("time", ""))
            if log.get("ip"):
                groups[key]["ips"].add(log["ip"])
            continue

        desc = m.group(1).strip()
        code = m.group(2)
        key = f"{desc}  ({code})"
        groups[key]["count"] += 1
        groups[key]["times"].append(log.get("time", ""))
        groups[key]["error_code"] = code
        if log.get("ip"):
            groups[key]["ips"].add(log["ip"])

    return dict(groups)


def print_report(groups: dict, total: int):
    """打印分类结果表格。"""
    print(f"总日志数: {total}")
    print(f"分类数:  {len(groups)}\n")

    header = f"{'错误描述':<55} {'次数':<6} {'首次':<18} {'末次':<18} {'Pod数':<6}"
    print(header)
    print("-" * len(header))

    for key in sorted(groups.keys()):
        g = groups[key]
        times_sorted = sorted(g["times"])
        first = times_sorted[0][:16]
        last = times_sorted[-1][:16] if len(times_sorted) > 1 else ""
        print(f"{key:<55} {g['count']:<6} {first:<18} {last:<18} {len(g['ips']):<6}")


def main():
    try:
        data = json.load(sys.stdin)
    except json.JSONDecodeError as e:
        print(f"错误: 无法解析 JSON — {e}", file=sys.stderr)
        sys.exit(1)

    logs = data if isinstance(data, list) else data.get("logs", data)
    if not isinstance(logs, list):
        print("错误: 输入既不是数组，也不包含 logs 字段", file=sys.stderr)
        sys.exit(1)

    groups = classify(logs)
    print_report(groups, len(logs))


if __name__ == "__main__":
    main()
